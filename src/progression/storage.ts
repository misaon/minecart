import { readSaveData, writeSaveData } from 'littlejsengine';
import { defaultSave, sanitizeSave, type SaveData } from './save';

const SAVE_NAME = 'minecart.save';
const SANDBOX = import.meta.env.DEV && new URLSearchParams(location.search).has('sandbox');

export const loadSave = (): SaveData =>
  SANDBOX ? defaultSave() : sanitizeSave(readSaveData(SAVE_NAME, {}));

export const storeSave = (save: SaveData): boolean => SANDBOX || writeSaveData(SAVE_NAME, save);
