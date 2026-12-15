import { uuid } from '../../utils/id.js';
import {
  DEFAULT_TIMEOUT_MS,
  EMPTY_AUTH,
  type KeyValue,
  type RequestDraft,
} from './request.types.js';

export function newKeyValue(key = '', value = ''): KeyValue {
  return { id: uuid(), key, value, enabled: true };
}

export function newDraft(): RequestDraft {
  return {
    id: null,
    collectionId: null,
    name: 'Untitled request',
    method: 'GET',
    url: '',
    queryParams: [],
    headers: [],
    auth: { ...EMPTY_AUTH },
    bodyType: 'none',
    bodyText: '',
    bodyFields: [],
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };
}
