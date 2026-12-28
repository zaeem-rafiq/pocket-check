/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as board from "../board.js";
import type * as boardActions from "../boardActions.js";
import type * as crons from "../crons.js";
import type * as lib_address from "../lib/address.js";
import type * as lib_config from "../lib/config.js";
import type * as lib_failureReport from "../lib/failureReport.js";
import type * as lib_fakeRunner from "../lib/fakeRunner.js";
import type * as lib_layout from "../lib/layout.js";
import type * as lib_lines from "../lib/lines.js";
import type * as lib_pageReader from "../lib/pageReader.js";
import type * as lib_phoneRunner from "../lib/phoneRunner.js";
import type * as lib_preflight from "../lib/preflight.js";
import type * as lib_publicUrl from "../lib/publicUrl.js";
import type * as lib_revylRunner from "../lib/revylRunner.js";
import type * as lib_webLayout from "../lib/webLayout.js";
import type * as runActions from "../runActions.js";
import type * as runs from "../runs.js";
import type * as suggestionActions from "../suggestionActions.js";
import type * as suggestions from "../suggestions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  board: typeof board;
  boardActions: typeof boardActions;
  crons: typeof crons;
  "lib/address": typeof lib_address;
  "lib/config": typeof lib_config;
  "lib/failureReport": typeof lib_failureReport;
  "lib/fakeRunner": typeof lib_fakeRunner;
  "lib/layout": typeof lib_layout;
  "lib/lines": typeof lib_lines;
  "lib/pageReader": typeof lib_pageReader;
  "lib/phoneRunner": typeof lib_phoneRunner;
  "lib/preflight": typeof lib_preflight;
  "lib/publicUrl": typeof lib_publicUrl;
  "lib/revylRunner": typeof lib_revylRunner;
  "lib/webLayout": typeof lib_webLayout;
  runActions: typeof runActions;
  runs: typeof runs;
  suggestionActions: typeof suggestionActions;
  suggestions: typeof suggestions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
