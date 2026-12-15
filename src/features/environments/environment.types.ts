export interface Environment {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnvironmentVariable {
  id: string;
  environmentId: string;
  key: string;
  /** For secret variables this is loaded from secure storage, not SQLite. */
  value: string;
  isSecret: boolean;
}

/** Resolved variables for interpolation. */
export interface VariableContext {
  values: Record<string, string>;
  /** Values of secret variables, used for redaction. */
  secretValues: string[];
}

export const EMPTY_VARIABLE_CONTEXT: VariableContext = {
  values: {},
  secretValues: [],
};
