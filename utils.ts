import { createDefine } from "fresh";

export interface State {
  apiBaseUrl: string;
  hasRefreshCookie: boolean;
}

export const define = createDefine<State>();
