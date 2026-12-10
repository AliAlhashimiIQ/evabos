import { app, BrowserWindow, ipcMain, protocol, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import log from 'electron-log';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import sqlite3 from 'sqlite3';
import {
  initDatabase,
  getSetting,
  setSetting,
  getAllSettings,
  closeDatabase,
  flushWalCheckpoint,
  restoreActiveSessions,
} from './db/database';
import { registerInventoryIpc } from './ipc/inventory';
import { registerPurchasingIpc } from './ipc/purchasing';
import { registerCustomerIpc } from './ipc/customers';
import { registerReturnsIpc } from './ipc/returns';
import { registerExpensesIpc } from './ipc/expenses';
import { registerReportsIpc } from './ipc/reports';
import { registerPrintingIpc } from './ipc/printing';
import { registerAuthIpc } from './ipc/auth';
import { registerBackupIpc } from './ipc/backup';
import { registerSalesIpc } from './ipc/sales';
import { registerExchangeRatesIpc } from './ipc/exchangeRates';
import { registerUsersIpc } from './ipc/users';
import { registerBranchesIpc } from './ipc/branches';
import { registerDashboardIpc } from './ipc/dashboard';
import { registerLicensingIpc } from './ipc/licensing';
import { registerSettingsIpc } from './ipc/settings';
import { registerEmailIpc } from './ipc/email';
import { registerTelegramIpc } from './ipc/telegram';
import { registerOnlineOrdersIpc } from './ipc/onlineOrders';
import { registerEmployeesIpc } from './ipc/employees';
import { registerCompanionIpc } from './ipc/companion';
import { registerBankDepositsIpc } from './ipc/bankDeposits';
import { startCompanionServer, stopCompanionServer } from './server/companionServer';
import { createBackup } from './db/backup';
import {
  getTelegramSettings,
  sendTelegramDailyReportAndBackup,
  startTelegramBotPolling,
  stopTelegramBotPolling,
  checkTelegramRecoveryOnStartup,
} from './db/telegram';
import { checkEmailRecoveryOnStartup } from './db/emailReports';

// Set explicit application name to lock userData directory across updates
app.setName('Wasl');
// Keep the data folder from the Sanad POS era so existing stores keep their database,
// settings and licence after the rename. Must run before the app is ready.
app.setPath('userData', path.join(app.getPath('appData'), 'Sanad POS'));

// Enforce Windows Application User Model ID for taskbar grouping and icon binding
if (process.platform === 'win32') {
  app.setAppUserModelId('com.sanad.pos');
}

// Enforce single application instance (prevent opening multiple windows/tabs)
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  log.warn('[main] Another instance of Wasl is already running. Terminating duplicate instance.');
  app.quit();
} else {
  app.on('second-instance', () => {
    log.info('[main] Second instance detected. Restoring and focusing existing window.');
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const DEV_SERVER_URL = 'http://localhost:5174';

// Configure logging
log.transports.file.level = 'info';
autoUpdater.logger = log;

function setupAutoUpdater() {
  autoUpdater.on('checking-for-update', () => {
    log.info('Checking for update...');
  });
  autoUpdater.on('update-available', (info) => {
    log.info('Update available.', info);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-available', info);
    }
  });
  autoUpdater.on('update-not-available', (info) => {
    log.info('Update not available.', info);
  });
  autoUpdater.on('error', (err) => {
    log.error('Error in auto-updater. ' + err);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-error', err.message);
    }
  });
  autoUpdater.on('download-progress', (progressObj) => {
    log.info(`Download progress: ${progressObj.percent}%`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-progress', progressObj);
    }
  });
  autoUpdater.on('update-downloaded', (info) => {
    log.info('Update downloaded');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-downloaded', info);
      // Ask user to restart? Or auto restart?
      // For now just notify.
    }
  });
}

let mainWindow: BrowserWindow | null = null;
let ipcRegistered = false;
let isReadyToQuit = false;
let hasExitTelegramRun = false;

async function performExitTelegramRoutine(): Promise<void> {
  if (hasExitTelegramRun) {
    return;
  }
  hasExitTelegramRun = true;

  try {
    await flushWalCheckpoint();
    const settings = await getTelegramSettings();
    if (settings.enabled && settings.notifyOnClose && settings.botToken && settings.chatId) {
      log.info('[main] Sending Telegram daily report & backup on application exit/shutdown...');
      await sendTelegramDailyReportAndBackup();
      log.info('[main] Telegram daily report & backup completed.');
    }
  } catch (tgErr) {
    log.error('[main] Failed to send Telegram daily report on exit:', tgErr);
  }
}

async function loadWindowContent(targetWindow: BrowserWindow): Promise<void> {
  if (isDev) {
    // Dev: Use Vite dev server
    await targetWindow.loadURL(DEV_SERVER_URL);
    return;
  }

  // Prod: Use custom app:// protocol for ES modules support
  const indexPath = path.join(__dirname, '../renderer/dist/index.html');
  const relativePath = path.relative(app.getAppPath(), indexPath).replace(/\\/g, '/');
  const appUrl = `app://${relativePath}`;
  await targetWindow.loadURL(appUrl);
}

function getAppIconPath(): string {
  const isWindows = process.platform === 'win32';
  const iconFileName = isWindows ? 'icon.ico' : 'icon.png';
  const candidates = [
    path.join(app.getAppPath(), 'build', iconFileName),
    path.join(app.getAppPath(), iconFileName),
    path.join(process.resourcesPath, 'build', iconFileName),
    path.join(process.resourcesPath, iconFileName),
    path.join(__dirname, '../build', iconFileName),
    path.join(__dirname, '../../build', iconFileName),
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(__dirname, '../build', 'icon.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return path.join(__dirname, '../build/icon.png');
}

async function createWindow(): Promise<void> {
  const iconPath = getAppIconPath();
  log.info('[main] Resolved application icon path:', iconPath);

  mainWindow = new BrowserWindow({
    title: 'Wasl - نظام وَصْل لإدارة المتاجر ونقاط البيع',
    width: 1280,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      devTools: isDev,
      // webSecurity is true by default - do NOT disable it
    },
  });

  if (process.platform === 'win32' && iconPath) {
    try {
      mainWindow.setIcon(iconPath);
    } catch (iconErr) {
      log.warn('[main] Failed to explicitly set window icon:', iconErr);
    }
  }

  if (!isDev) {
    mainWindow.removeMenu();
  }

  mainWindow.maximize();

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https:') ||
      url.startsWith('http:') ||
      url.startsWith('mailto:') ||
      url.startsWith('tel:')
    ) {
      shell.openExternal(url).catch((err) => {
        log.error('[main] Failed to open external URL:', err);
      });
    }
    return { action: 'deny' };
  });

  // Intercept navigation to ensure it stays within app:// protocol
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!isDev && mainWindow) {
      const parsedUrl = new URL(navigationUrl);

      // Only allow app:// protocol in production
      if (parsedUrl.protocol !== 'app:') {
        event.preventDefault();
        // If it's trying to reload, reload using the current app:// URL
        const currentUrl = mainWindow.webContents.getURL();
        if (currentUrl && currentUrl.startsWith('app://')) {
          mainWindow.webContents.loadURL(currentUrl);
        }
      }
    }
  });

  await loadWindowContent(mainWindow);

  if (isDev) {
    mainWindow.webContents.openDevTools();
  } else {
    // In production: block inspection and developer hotkeys
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow?.webContents.closeDevTools();
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (
        input.key === 'F12' ||
        (input.control && input.shift && (input.key.toLowerCase() === 'i' || input.key.toLowerCase() === 'j')) ||
        (input.control && input.key.toLowerCase() === 'r') ||
        input.key === 'F5'
      ) {
        event.preventDefault();
      }
    });
  }

  // Fix Chromium focus desync bug on Windows
  // When the window regains focus, ensure webContents also has focus
  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.focus();
    }
  });

  // Also fix focus when the app becomes active
  mainWindow.on('show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.focus();
    }
  });

  // Intercept window close (X button or Alt+F4)
  mainWindow.on('close', (event) => {
    if (!isReadyToQuit) {
      // Synchronously halt window destroy, hide immediately, and initiate graceful exit
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.hide();
      }
      app.quit();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const registerIpcHandlers = (): void => {
  if (ipcRegistered) {
    return;
  }

  ipcMain.handle('db:get-setting', async (_event, key: string) => {
    try {
      return getSetting(key);
    } catch (err) {
      log.error('[ipc] db:get-setting failed:', err);
      return null;
    }
  });

  ipcMain.handle('app:check-for-updates', async () => {
    try {
      if (!isDev) {
        return autoUpdater.checkForUpdates();
      }
      return { status: 'dev-mode', message: 'Updates not available in dev mode' };
    } catch (err) {
      log.error('[ipc] app:check-for-updates failed:', err);
      return { status: 'error', message: String(err) };
    }
  });

  // Forward auto-updater events to renderer
  autoUpdater.on('checking-for-update', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', 'checking');
  });
  autoUpdater.on('update-available', (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', 'available', info);
  });
  autoUpdater.on('update-not-available', (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', 'not-available', info);
  });
  autoUpdater.on('error', (err) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', 'error', err.message);
  });
  autoUpdater.on('download-progress', (progressObj) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-download-progress', progressObj);
  });
  autoUpdater.on('update-downloaded', (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', 'downloaded', info);
  });

  ipcMain.handle('db:set-setting', async (_event, key: string, value: string) => {
    try {
      // Block writes to sensitive keys that could be exploited
      const sensitiveKeys = ['license_key', 'license_activated_at'];
      if (sensitiveKeys.includes(key)) {
        log.warn(`[ipc] Blocked direct write to sensitive setting: ${key}`);
        throw new Error('Cannot modify this setting directly');
      }
      await setSetting(key, value);
      return true;
    } catch (err) {
      log.error('[ipc] db:set-setting failed:', err);
      throw err;
    }
  });

  ipcMain.handle('db:get-all-settings', async () => {
    try {
      return getAllSettings();
    } catch (err) {
      log.error('[ipc] db:get-all-settings failed:', err);
      return [];
    }
  });

  ipcMain.handle('app:relaunch', () => {
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('app:get-version', () => {
    return app.getVersion();
  });

  ipcMain.handle('app:quit-and-install', () => {
    autoUpdater.quitAndInstall(false, true);
  });

  ipcMain.handle('app:reset-focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.blur();
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.focus();
        }
      }, 100);
    }
  });

  ipcMain.handle('app:open-external', async (_event, url: string) => {
    try {
      if (
        typeof url === 'string' &&
        (url.startsWith('https://') ||
          url.startsWith('http://') ||
          url.startsWith('mailto:') ||
          url.startsWith('tel:'))
      ) {
        await shell.openExternal(url);
        return { success: true };
      }
      return { success: false, error: 'Invalid URL protocol' };
    } catch (err: any) {
      log.error('[main] app:open-external failed:', err);
      return { success: false, error: err?.message || 'Failed to open URL' };
    }
  });

  ipcMain.handle('legal:get-document', async (_event, type: 'eula' | 'privacy' | 'terms') => {
    try {
      const fileName = type === 'eula' ? 'EULA.md' : (type === 'privacy' ? 'PRIVACY_POLICY.md' : 'TERMS_OF_SERVICE.md');
      const filePath = path.join(app.getAppPath(), 'legal', fileName);
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath, 'utf8');
      }
      return 'Document not found.';
    } catch (err) {
      log.error('[legal] Failed to read legal doc:', err);
      return 'Error loading document.';
    }
  });

  ipcRegistered = true;
};

// Daily backup scheduler
let dailyBackupTimeout: NodeJS.Timeout | null = null;
let dailyBackupInterval: NodeJS.Timeout | null = null;

const performBackup = async (): Promise<void> => {
  log.info('[backup] Starting scheduled backup...');

  try {
    const startTime = Date.now();
    await createBackup();
    const duration = ((Date.now() - startTime) / 1000).toFixed(1);

    log.info(`[backup] Completed successfully in ${duration}s`);

    // Notify renderer (optional - show toast notification)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backup:completed', {
        success: true,
        duration
      });
    }
  } catch (err) {
    log.error('[backup] Failed:', err);

    // Notify renderer of failure
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backup:completed', {
        success: false,
        error: err instanceof Error ? err.message : 'Unknown error'
      });
    }
  }
};

const scheduleDailyBackup = (): void => {
  // Clear any existing timers
  if (dailyBackupTimeout) clearTimeout(dailyBackupTimeout);
  if (dailyBackupInterval) clearInterval(dailyBackupInterval);

  log.info('[backup] Scheduling daily backup (deferred 10s to avoid blocking startup)...');

  // Defer first backup by 10 seconds (app fully loaded)
  dailyBackupTimeout = setTimeout(async () => {
    await performBackup();

    // Schedule subsequent backups every 24 hours
    dailyBackupInterval = setInterval(performBackup, 24 * 60 * 60 * 1000);
  }, 10000); // 10 seconds delay
};

// Daily email report scheduler
let dailyEmailTimeout: NodeJS.Timeout | null = null;
let dailyEmailInterval: NodeJS.Timeout | null = null;

const scheduleDailyEmailReport = async (): Promise<void> => {
  if (dailyEmailTimeout) clearTimeout(dailyEmailTimeout);
  if (dailyEmailInterval) clearInterval(dailyEmailInterval);

  log.info('[email] Scheduling daily email reports...');

  // Get send time from settings (default 20:00)
  let sendTime = '20:00';
  try {
    const { getEmailSettings } = await import('./db/emailReports');
    const settings = await getEmailSettings();
    sendTime = settings.sendTime || '20:00';
  } catch (err) {
    log.warn('[email] Could not load settings, using default 20:00');
  }

  // Parse hour and minute from sendTime (format "HH:MM")
  const [hours, minutes] = sendTime.split(':').map(Number);
  const targetHour = hours || 20;
  const targetMinute = minutes || 0;

  // Calculate time until target time today or tomorrow
  const now = new Date();
  let target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), targetHour, targetMinute, 0, 0);

  // If it's past the target time, schedule for tomorrow
  if (now.getTime() >= target.getTime()) {
    target.setDate(target.getDate() + 1);
  }

  const msUntilTarget = target.getTime() - now.getTime();
  log.info(`[email] Next email report scheduled for ${target.toLocaleString()} (${sendTime})`);

  dailyEmailTimeout = setTimeout(async () => {
    try {
      const { sendDailyReport } = await import('./db/emailReports');
      const result = await sendDailyReport();
      log.info('[email] Daily report result:', result);
    } catch (err) {
      log.error('[email] Failed to send daily report:', err);
    }

    // Schedule subsequent emails every 24 hours
    dailyEmailInterval = setInterval(async () => {
      try {
        const { sendDailyReport } = await import('./db/emailReports');
        const result = await sendDailyReport();
        log.info('[email] Daily report result:', result);
      } catch (err) {
        log.error('[email] Failed to send daily report:', err);
      }
    }, 24 * 60 * 60 * 1000);
  }, msUntilTarget);
};

// Register custom protocol for production to handle ES modules
if (!isDev) {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'app',
      privileges: {
        secure: true,
        standard: true,
        corsEnabled: true,
        supportFetchAPI: true,
        stream: true,
      },
    },
  ]);
}

app.whenReady().then(async () => {
  // Register custom protocol handler for production
  if (!isDev) {
    protocol.registerBufferProtocol('app', (request, callback) => {
      const url = request.url.replace('app://', '');
      const filePath = path.join(app.getAppPath(), url);

      try {
        const data = fs.readFileSync(filePath);
        const ext = path.extname(filePath).toLowerCase();
        let mimeType = 'text/plain';

        if (ext === '.html') mimeType = 'text/html';
        else if (ext === '.js') mimeType = 'application/javascript';
        else if (ext === '.css') mimeType = 'text/css';
        else if (ext === '.json') mimeType = 'application/json';
        else if (ext === '.png') mimeType = 'image/png';
        else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
        else if (ext === '.svg') mimeType = 'image/svg+xml';

        callback({ mimeType, data });
      } catch (error) {
        log.error('[protocol] Failed to load:', filePath, error);
        callback({ error: -6 }); // FILE_NOT_FOUND
      }
    });
  }
  await initDatabase();
  await restoreActiveSessions();
  registerIpcHandlers();
  registerAuthIpc();
  registerInventoryIpc();
  registerPurchasingIpc();
  registerCustomerIpc();
  registerReturnsIpc();
  registerExpensesIpc();
  registerSalesIpc();
  registerExchangeRatesIpc();
  registerReportsIpc();
  registerPrintingIpc();
  registerBackupIpc();
  registerUsersIpc();
  registerBranchesIpc();
  registerDashboardIpc();
  registerLicensingIpc();
  registerSettingsIpc();
  registerEmailIpc();
  registerTelegramIpc();
  registerOnlineOrdersIpc();
  registerEmployeesIpc();
  registerCompanionIpc();
  registerBankDepositsIpc();
  scheduleDailyBackup();
  scheduleDailyEmailReport();

  await createWindow();
  if (mainWindow) {
    startCompanionServer(mainWindow);
  }
  startTelegramBotPolling().catch((err) => {
    log.error('[main] startTelegramBotPolling error:', err);
  });

  // Check for missed Telegram & Email reports from yesterday (recovery check)
  setTimeout(() => {
    checkTelegramRecoveryOnStartup().catch((err) => log.error('[main] checkTelegramRecovery error:', err));
    checkEmailRecoveryOnStartup().catch((err) => log.error('[main] checkEmailRecovery error:', err));
  }, 5000);

  if (!isDev) {
    setupAutoUpdater();
    autoUpdater.checkForUpdatesAndNotify();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', (event) => {
  if (isReadyToQuit) {
    return;
  }

  // Prevent quit SYNCHRONOUSLY to hold process until close report & backup finishes
  event.preventDefault();

  stopTelegramBotPolling();
  stopCompanionServer();

  if (dailyBackupTimeout) {
    clearTimeout(dailyBackupTimeout);
    dailyBackupTimeout = null;
  }
  if (dailyBackupInterval) {
    clearInterval(dailyBackupInterval);
    dailyBackupInterval = null;
  }

  (async () => {
    try {
      await performExitTelegramRoutine();
    } catch (err) {
      log.error('[main] Error in before-quit routine:', err);
    } finally {
      try {
        await closeDatabase();
      } catch (dbErr) {
        log.error('[main] Error closing database on exit:', dbErr);
      }
      isReadyToQuit = true;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.destroy();
      }
      app.quit();
    }
  })();
});
