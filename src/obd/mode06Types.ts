export interface Mode06Test {
  tid: number;
  mid: number;
  name: string;
  value: number;
  min: number | null;
  max: number | null;
  unit: string;
  /** null when the car gave no limits to judge by. */
  pass: boolean | null;
}

export interface Mode06Result {
  supported: boolean;
  tests: Mode06Test[];
}
