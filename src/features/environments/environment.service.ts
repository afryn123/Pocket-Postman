import { secretKeys, secrets } from '../../lib/secure-storage.js';
import * as repository from './environment.repository.js';
import type {
  EnvironmentVariable,
  VariableContext,
} from './environment.types.js';
import { EMPTY_VARIABLE_CONTEXT } from './environment.types.js';

const VARIABLE_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

export interface InterpolationResult {
  value: string;
  /** Referenced variables that are not defined. */
  missing: string[];
}

/** Replaces Postman-style `{{name}}` references with variable values. */
export function interpolate(
  text: string,
  variables: Record<string, string>,
): InterpolationResult {
  const missing: string[] = [];
  // A Map avoids prototype keys like "constructor" and needs no Object.hasOwn.
  const lookup = new Map(Object.entries(variables));
  const value = text.replace(VARIABLE_PATTERN, (match, name: string) => {
    const resolved = lookup.get(name);
    if (resolved !== undefined) return resolved;
    if (!missing.includes(name)) missing.push(name);
    return match;
  });
  return { value, missing };
}

const VARIABLE_KEY = /^[A-Za-z0-9_.-]+$/;

/** Validates a set of variables; returns an error message or null. */
export function validateVariables(
  variables: Pick<EnvironmentVariable, 'key'>[],
): string | null {
  const seen = new Set<string>();
  for (const { key } of variables) {
    if (!VARIABLE_KEY.test(key)) {
      return `Variable name "${key}" may only contain letters, digits, "_", "-" and ".".`;
    }
    if (seen.has(key)) return `Variable "${key}" is defined more than once.`;
    seen.add(key);
  }
  return null;
}

/** Loads variables with secret values read from secure storage. */
export async function loadVariables(
  environmentId: string,
): Promise<EnvironmentVariable[]> {
  const stored = await repository.listStoredVariables(environmentId);
  return Promise.all(
    stored.map(async (variable) => ({
      ...variable,
      value: variable.isSecret
        ? ((await secrets().get(secretKeys.environmentVariable(variable.id))) ??
          '')
        : (variable.value ?? ''),
    })),
  );
}

/** Saves variables: secrets go to secure storage, the rest to SQLite. */
export async function saveVariables(
  environmentId: string,
  variables: EnvironmentVariable[],
): Promise<void> {
  const error = validateVariables(variables);
  if (error) throw new Error(error);

  const previous = await repository.listStoredVariables(environmentId);
  const keptIds = new Set(variables.map((v) => v.id));

  for (const variable of variables) {
    const key = secretKeys.environmentVariable(variable.id);
    if (variable.isSecret) await secrets().set(key, variable.value);
    else await secrets().remove(key);
  }

  await repository.replaceVariables(
    environmentId,
    variables.map((v) => ({ ...v, value: v.isSecret ? null : v.value })),
  );

  for (const old of previous) {
    if (old.isSecret && !keptIds.has(old.id)) {
      await secrets().remove(secretKeys.environmentVariable(old.id));
    }
  }
}

export async function deleteEnvironment(environmentId: string): Promise<void> {
  const stored = await repository.listStoredVariables(environmentId);
  await repository.deleteEnvironment(environmentId);
  for (const variable of stored) {
    if (variable.isSecret) {
      await secrets().remove(secretKeys.environmentVariable(variable.id));
    }
  }
}

export async function loadVariableContext(
  environmentId: string | null,
): Promise<VariableContext> {
  if (!environmentId) return EMPTY_VARIABLE_CONTEXT;
  const variables = await loadVariables(environmentId);
  const values: Record<string, string> = {};
  const secretValues: string[] = [];
  for (const variable of variables) {
    values[variable.key] = variable.value;
    if (variable.isSecret && variable.value) secretValues.push(variable.value);
  }
  return { values, secretValues };
}
