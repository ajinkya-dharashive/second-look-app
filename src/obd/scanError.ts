export type ScanErrorKind = 'connect' | 'init' | 'lost' | 'permission' | 'refused' | 'bluetooth' | 'cancelled' | 'busy';

export class ScanError extends Error {
  constructor(
    public readonly kind: ScanErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'ScanError';
  }
}
