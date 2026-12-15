import { methodColor } from '../features/request/http-methods.js';

export function MethodBadge({ method }: { method: string }) {
  return (
    <text className="method" style={{ color: methodColor(method) }}>
      {method}
    </text>
  );
}
