// node-cron@3.0.3 ships no type declarations of its own, and
// @types/node-cron is a stub pointing back at those non-existent types.
declare module "node-cron" {
  export function schedule(
    expression: string,
    func: () => void,
    options?: { scheduled?: boolean; timezone?: string }
  ): { start: () => void; stop: () => void };
  export function validate(expression: string): boolean;
}
