import type { SheetReader, SheetTabs } from "./types";

export class MemorySheetReader implements SheetReader {
  constructor(private readonly tabs: SheetTabs) {}

  readTabs(): Promise<SheetTabs> {
    return Promise.resolve(this.tabs);
  }
}
