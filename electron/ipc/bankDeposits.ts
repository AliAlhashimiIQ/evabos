import { ipcMain } from 'electron';
import {
  getBankReconciliationSummary,
  createBankDeposit,
  listBankDeposits,
  getBankDepositById,
  updateBankDeposit,
  deleteBankDeposit,
} from '../db/database';
import type { BankDepositInput, BankDepositUpdateInput } from '../db/types';
import { requireRole } from './auth';

let handlersRegistered = false;

export function registerBankDepositsIpc(): void {
  if (handlersRegistered) {
    return;
  }

  ipcMain.handle(
    'bankDeposits:getSummary',
    requireRole(['admin', 'manager'])(async (_event, session, ...args) => {
      const branchId = (args[0] as number | undefined) ?? session?.branchId ?? undefined;
      const customStart = args[1] as string | undefined;
      const customEnd = args[2] as string | undefined;
      return getBankReconciliationSummary(branchId, customStart, customEnd);
    }),
  );

  ipcMain.handle(
    'bankDeposits:create',
    requireRole(['admin', 'manager'])(async (_event, session, ...args) => {
      if (!session) throw new Error('Unauthorized');
      const payload = args[0] as BankDepositInput;
      return createBankDeposit(payload, session.userId);
    }),
  );

  ipcMain.handle(
    'bankDeposits:list',
    requireRole(['admin', 'manager'])(async (_event, session, ...args) => {
      const branchId = args[0] as number | undefined;
      const startDate = args[1] as string | undefined;
      const endDate = args[2] as string | undefined;
      const effectiveBranchId = branchId ?? (session?.branchId ?? undefined);
      return listBankDeposits(effectiveBranchId, startDate, endDate);
    }),
  );

  ipcMain.handle(
    'bankDeposits:getById',
    requireRole(['admin', 'manager'])(async (_event, _session, ...args) => {
      const id = args[0] as number;
      return getBankDepositById(id);
    }),
  );

  ipcMain.handle(
    'bankDeposits:update',
    requireRole(['admin', 'manager'])(async (_event, session, ...args) => {
      if (!session) throw new Error('Unauthorized');
      const id = Number(args[0]);
      const payload = args[1] as BankDepositUpdateInput;
      return updateBankDeposit(id, payload, session.userId);
    }),
  );

  ipcMain.handle(
    'bankDeposits:delete',
    requireRole(['admin', 'manager'])(async (_event, session, ...args) => {
      if (!session) throw new Error('Unauthorized');
      const id = Number(args[0]);
      return deleteBankDeposit(id, session.userId);
    }),
  );

  handlersRegistered = true;
}
