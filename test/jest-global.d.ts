// Global Jest type definitions to make TypeScript happy
declare global {
  const jest: {
    fn: () => any;
    mock: (moduleName: string, factory?: () => any) => void;
    clearAllMocks: () => void;
  };

  const describe: (name: string, fn: () => void) => void;
  const beforeEach: (fn: () => void) => void;
  const it: (name: string, fn: () => Promise<void> | void) => void;
  const expect: any;
}

export {};