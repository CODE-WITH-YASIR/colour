import type {
  CustomTokenEntry,
  DesignSnapshot,
  EditHistoryEntry,
  ElementOverride,
  ElementStyleProps,
  SemanticRoleKey,
  WorkspaceProject,
} from "@/types/chroma";

export type EditableElementProperty = keyof ElementStyleProps | "locked" | "hidden";

export interface StudioEditableState {
  selectedDirectionId: string;
  themePolarity: "light" | "dark";
  tokenOverrides: Partial<Record<SemanticRoleKey, string>>;
  customTokens: CustomTokenEntry[];
  elementOverrides: Record<string, ElementOverride>;
}

export interface StudioReducerState {
  present: StudioEditableState;
  past: StudioEditableState[];
  future: StudioEditableState[];
  history: EditHistoryEntry[];
  snapshots: DesignSnapshot[];
  selectedElementId: string;
  selectedElementIds: string[];
  recentColors: string[];
  favoriteColors: string[];
  dirty: boolean;
}

export type StudioAction =
  | {
      type: "SET_ELEMENT_PROPERTY";
      elementId: string;
      selector: string;
      label: string;
      property: EditableElementProperty;
      value: string | number | boolean;
      viewport?: "desktop" | "tablet" | "mobile";
    }
  | {
      type: "RESET_ELEMENT_PROPERTY";
      elementId: string;
      label: string;
      property: EditableElementProperty;
      viewport?: "desktop" | "tablet" | "mobile";
    }
  | { type: "RESET_ELEMENT"; elementId: string; label: string }
  | {
      type: "TOGGLE_ELEMENT_LOCK";
      elementId: string;
      selector: string;
      label: string;
    }
  | {
      type: "TOGGLE_ELEMENT_VISIBILITY";
      elementId: string;
      selector: string;
      label: string;
    }
  | {
      type: "SELECT_ELEMENT";
      elementId: string;
      additive?: boolean;
    }
  | {
      type: "SET_TOKEN_VALUE";
      role: SemanticRoleKey;
      hex: string;
      previousHex: string;
    }
  | {
      type: "SET_TOKEN_VALUES";
      primaryRole: SemanticRoleKey;
      updates: Partial<Record<SemanticRoleKey, string>>;
      previousHex: string;
    }
  | { type: "RESET_TOKEN_VALUE"; role: SemanticRoleKey; previousHex: string }
  | { type: "RESET_THEME" }
  | { type: "SELECT_DIRECTION"; directionId: string; polarity: "light" | "dark" }
  | { type: "SET_THEME_POLARITY"; polarity: "light" | "dark" }
  | { type: "ADD_CUSTOM_TOKEN"; token: CustomTokenEntry }
  | { type: "UPDATE_CUSTOM_TOKEN"; id: string; patch: Partial<CustomTokenEntry> }
  | { type: "DELETE_CUSTOM_TOKEN"; id: string }
  | { type: "SAVE_SNAPSHOT"; name: string }
  | { type: "DUPLICATE_SNAPSHOT"; snapshotId: string }
  | { type: "RESTORE_SNAPSHOT"; snapshotId: string }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "ADD_RECENT_COLOR"; hex: string }
  | { type: "TOGGLE_FAVORITE_COLOR"; hex: string }
  | { type: "MARK_SAVED" }
  | { type: "HYDRATE_PROJECT"; project: WorkspaceProject };

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function pushRecent(list: string[], maybeColor: string | number): string[] {
  if (typeof maybeColor !== "string" || !/^#[0-9a-fA-F]{6}$/i.test(maybeColor)) {
    return list;
  }
  const upper = maybeColor.toUpperCase();
  return [upper, ...list.filter((c) => c !== upper)].slice(0, 16);
}

function recordTx(
  state: StudioReducerState,
  nextPresent: StudioEditableState,
  entry: Omit<EditHistoryEntry, "id" | "timestamp">,
  recentColor?: string | number
): StudioReducerState {
  const tx: EditHistoryEntry = {
    id: uid(),
    timestamp: new Date().toISOString(),
    ...entry,
  };
  return {
    ...state,
    past: [...state.past.slice(-49), state.present],
    present: nextPresent,
    future: [],
    history: [tx, ...state.history].slice(0, 120),
    recentColors: recentColor !== undefined ? pushRecent(state.recentColors, recentColor) : state.recentColors,
    dirty: true,
  };
}

export function createInitialStudioState(
  selectedDirectionId: string,
  themePolarity: "light" | "dark",
  defaultElementId = "el-header"
): StudioReducerState {
  return {
    present: {
      selectedDirectionId,
      themePolarity,
      tokenOverrides: {},
      customTokens: [],
      elementOverrides: {},
    },
    past: [],
    future: [],
    history: [],
    snapshots: [],
    selectedElementId: defaultElementId,
    selectedElementIds: [defaultElementId],
    recentColors: [],
    favoriteColors: [],
    dirty: false,
  };
}

export function studioReducer(
  state: StudioReducerState,
  action: StudioAction
): StudioReducerState {
  switch (action.type) {
    case "SELECT_ELEMENT": {
      if (action.additive) {
        const exists = state.selectedElementIds.includes(action.elementId);
        const nextIds = exists && state.selectedElementIds.length > 1
          ? state.selectedElementIds.filter((id) => id !== action.elementId)
          : exists
            ? state.selectedElementIds
            : [...state.selectedElementIds, action.elementId];
        return {
          ...state,
          selectedElementId: action.elementId,
          selectedElementIds: nextIds,
        };
      }
      return {
        ...state,
        selectedElementId: action.elementId,
        selectedElementIds: [action.elementId],
      };
    }

    case "TOGGLE_ELEMENT_LOCK": {
      const existing = state.present.elementOverrides[action.elementId] ?? {
        elementId: action.elementId,
        selector: action.selector,
        label: action.label,
      };
      const nextLocked = !existing.locked;
      const nextPresent: StudioEditableState = {
        ...state.present,
        elementOverrides: {
          ...state.present.elementOverrides,
          [action.elementId]: { ...existing, locked: nextLocked },
        },
      };
      return recordTx(state, nextPresent, {
        targetType: "element",
        targetId: action.elementId,
        targetLabel: action.label,
        property: "locked",
        previousValue: String(Boolean(existing.locked)),
        newValue: String(nextLocked),
      });
    }

    case "TOGGLE_ELEMENT_VISIBILITY": {
      const existing = state.present.elementOverrides[action.elementId] ?? {
        elementId: action.elementId,
        selector: action.selector,
        label: action.label,
      };
      if (existing.locked) return state;
      const nextHidden = !existing.hidden;
      const nextPresent: StudioEditableState = {
        ...state.present,
        elementOverrides: {
          ...state.present.elementOverrides,
          [action.elementId]: { ...existing, hidden: nextHidden },
        },
      };
      return recordTx(state, nextPresent, {
        targetType: "element",
        targetId: action.elementId,
        targetLabel: action.label,
        property: "visibility",
        previousValue: existing.hidden ? "hidden" : "visible",
        newValue: nextHidden ? "hidden" : "visible",
      });
    }

    case "SET_ELEMENT_PROPERTY": {
      const existing = state.present.elementOverrides[action.elementId] ?? {
        elementId: action.elementId,
        selector: action.selector,
        label: action.label,
      };
      if (existing.locked && action.property !== "locked") return state;

      const vp = action.viewport;
      if ((vp === "tablet" || vp === "mobile") && action.property !== "locked" && action.property !== "hidden") {
        const currentScope = existing[vp] ?? {};
        const prevVal = String((currentScope as Record<string, unknown>)[action.property] ?? "inherited");
        const nextVal = String(action.value);
        if (prevVal === nextVal) return state;
        const updatedOverride: ElementOverride = {
          ...existing,
          [vp]: {
            ...currentScope,
            [action.property]: action.value,
          },
        };
        const nextPresent: StudioEditableState = {
          ...state.present,
          elementOverrides: {
            ...state.present.elementOverrides,
            [action.elementId]: updatedOverride,
          },
        };
        return recordTx(
          state,
          nextPresent,
          {
            targetType: "element",
            targetId: action.elementId,
            targetLabel: `${action.label} (${vp})`,
            property: `${vp}.${String(action.property)}`,
            previousValue: prevVal,
            newValue: nextVal,
          },
          typeof action.value === "string" || typeof action.value === "number" ? action.value : undefined
        );
      }

      const prevVal = String((existing as unknown as Record<string, unknown>)[action.property] ?? "inherited");
      const nextVal = String(action.value);
      if (prevVal === nextVal) return state;

      const updatedOverride: ElementOverride = {
        ...existing,
        [action.property]: action.value,
      };
      const nextPresent: StudioEditableState = {
        ...state.present,
        elementOverrides: {
          ...state.present.elementOverrides,
          [action.elementId]: updatedOverride,
        },
      };
      return recordTx(
        state,
        nextPresent,
        {
          targetType: "element",
          targetId: action.elementId,
          targetLabel: action.label,
          property: String(action.property),
          previousValue: prevVal,
          newValue: nextVal,
        },
        typeof action.value === "string" || typeof action.value === "number" ? action.value : undefined
      );
    }

    case "RESET_ELEMENT_PROPERTY": {
      const existing = state.present.elementOverrides[action.elementId];
      if (!existing || existing.locked) return state;
      const vp = action.viewport;
      if ((vp === "tablet" || vp === "mobile") && action.property !== "locked" && action.property !== "hidden") {
        const scoped = existing[vp] as Record<string, unknown> | undefined;
        if (!scoped || scoped[action.property] === undefined) return state;
        const prevVal = String(scoped[action.property]);
        const clonedScope = { ...scoped };
        delete clonedScope[action.property];
        const cloned: Record<string, unknown> = {
          ...existing,
          [vp]: Object.keys(clonedScope).length > 0 ? clonedScope : undefined,
        };
        if (!cloned[vp]) delete cloned[vp];
        const hasRemaining = Object.keys(cloned).some(
          (k) => !["elementId", "selector", "label"].includes(k)
        );
        const nextOverrides = { ...state.present.elementOverrides };
        if (hasRemaining) nextOverrides[action.elementId] = cloned as unknown as ElementOverride;
        else delete nextOverrides[action.elementId];
        return recordTx(state, { ...state.present, elementOverrides: nextOverrides }, {
          targetType: "element",
          targetId: action.elementId,
          targetLabel: `${action.label} (${vp})`,
          property: `${vp}.${String(action.property)}`,
          previousValue: prevVal,
          newValue: "reset",
        });
      }

      if ((existing as unknown as Record<string, unknown>)[action.property] === undefined) return state;
      const prevVal = String((existing as unknown as Record<string, unknown>)[action.property]);
      const cloned: Record<string, unknown> = { ...existing };
      delete cloned[action.property];

      const hasRemaining = Object.keys(cloned).some(
        (k) => !["elementId", "selector", "label"].includes(k)
      );
      const nextOverrides = { ...state.present.elementOverrides };
      if (hasRemaining) {
        nextOverrides[action.elementId] = cloned as unknown as ElementOverride;
      } else {
        delete nextOverrides[action.elementId];
      }

      return recordTx(
        state,
        { ...state.present, elementOverrides: nextOverrides },
        {
          targetType: "element",
          targetId: action.elementId,
          targetLabel: action.label,
          property: String(action.property),
          previousValue: prevVal,
          newValue: "reset",
        }
      );
    }

    case "RESET_ELEMENT": {
      if (!state.present.elementOverrides[action.elementId]) return state;
      const nextOverrides = { ...state.present.elementOverrides };
      delete nextOverrides[action.elementId];
      return recordTx(
        state,
        { ...state.present, elementOverrides: nextOverrides },
        {
          targetType: "element",
          targetId: action.elementId,
          targetLabel: action.label,
          property: "all properties",
          previousValue: "custom",
          newValue: "reset",
        }
      );
    }

    case "SET_TOKEN_VALUE": {
      const upper = action.hex.toUpperCase();
      if (action.previousHex.toUpperCase() === upper) return state;
      const nextPresent: StudioEditableState = {
        ...state.present,
        tokenOverrides: {
          ...state.present.tokenOverrides,
          [action.role]: upper,
        },
      };
      return recordTx(
        state,
        nextPresent,
        {
          targetType: "token",
          targetId: action.role,
          targetLabel: `--color-${action.role}`,
          property: "value",
          previousValue: action.previousHex,
          newValue: upper,
        },
        upper
      );
    }

    case "SET_TOKEN_VALUES": {
      const normalizedEntries = Object.entries(action.updates).filter(
        (entry): entry is [SemanticRoleKey, string] => typeof entry[1] === "string" && entry[1].length > 0
      );
      if (normalizedEntries.length === 0) return state;
      const normalizedMap: Partial<Record<SemanticRoleKey, string>> = {};
      for (const [k, v] of normalizedEntries) {
        normalizedMap[k] = v.toUpperCase();
      }
      const primaryNew = normalizedMap[action.primaryRole] ?? normalizedEntries[0][1].toUpperCase();
      const nextPresent: StudioEditableState = {
        ...state.present,
        tokenOverrides: {
          ...state.present.tokenOverrides,
          ...normalizedMap,
        },
      };
      return recordTx(
        state,
        nextPresent,
        {
          targetType: "token",
          targetId: action.primaryRole,
          targetLabel: `--color-${action.primaryRole}`,
          property: normalizedEntries.length > 1 ? "value + dependents" : "value",
          previousValue: action.previousHex,
          newValue: primaryNew,
        },
        primaryNew
      );
    }

    case "RESET_TOKEN_VALUE": {
      if (!state.present.tokenOverrides[action.role]) return state;
      const nextTokens = { ...state.present.tokenOverrides };
      delete nextTokens[action.role];
      return recordTx(
        state,
        { ...state.present, tokenOverrides: nextTokens },
        {
          targetType: "token",
          targetId: action.role,
          targetLabel: `--color-${action.role}`,
          property: "value",
          previousValue: action.previousHex,
          newValue: "default",
        }
      );
    }

    case "RESET_THEME": {
      return recordTx(
        state,
        {
          ...state.present,
          tokenOverrides: {},
          elementOverrides: {},
        },
        {
          targetType: "theme",
          targetId: state.present.selectedDirectionId,
          targetLabel: "Complete Theme",
          property: "all overrides",
          previousValue: "customized",
          newValue: "direction default",
        }
      );
    }

    case "SELECT_DIRECTION": {
      if (state.present.selectedDirectionId === action.directionId) return state;
      return recordTx(
        state,
        {
          ...state.present,
          selectedDirectionId: action.directionId,
          themePolarity: action.polarity,
          tokenOverrides: {},
        },
        {
          targetType: "theme",
          targetId: action.directionId,
          targetLabel: "Design Direction",
          property: "direction",
          previousValue: state.present.selectedDirectionId,
          newValue: action.directionId,
        }
      );
    }

    case "SET_THEME_POLARITY": {
      if (state.present.themePolarity === action.polarity) return state;
      return recordTx(
        state,
        {
          ...state.present,
          themePolarity: action.polarity,
          tokenOverrides: {},
        },
        {
          targetType: "theme",
          targetId: action.polarity,
          targetLabel: "Theme Polarity",
          property: "mode",
          previousValue: state.present.themePolarity,
          newValue: action.polarity,
        }
      );
    }

    case "ADD_CUSTOM_TOKEN": {
      const nextCustom = [...state.present.customTokens, action.token];
      return recordTx(
        state,
        { ...state.present, customTokens: nextCustom },
        {
          targetType: "token",
          targetId: action.token.id,
          targetLabel: action.token.name,
          property: "created",
          previousValue: "none",
          newValue: action.token.hex,
        },
        action.token.hex
      );
    }

    case "UPDATE_CUSTOM_TOKEN": {
      const existing = state.present.customTokens.find((t) => t.id === action.id);
      if (!existing) return state;
      const nextCustom = state.present.customTokens.map((t) =>
        t.id === action.id ? { ...t, ...action.patch } : t
      );
      return recordTx(
        state,
        { ...state.present, customTokens: nextCustom },
        {
          targetType: "token",
          targetId: action.id,
          targetLabel: action.patch.name ?? existing.name,
          property: action.patch.hex ? "hex" : "metadata",
          previousValue: action.patch.hex ? existing.hex : existing.name,
          newValue: action.patch.hex ?? action.patch.name ?? "updated",
        },
        action.patch.hex
      );
    }

    case "DELETE_CUSTOM_TOKEN": {
      const existing = state.present.customTokens.find((t) => t.id === action.id);
      if (!existing) return state;
      return recordTx(
        state,
        {
          ...state.present,
          customTokens: state.present.customTokens.filter((t) => t.id !== action.id),
        },
        {
          targetType: "token",
          targetId: action.id,
          targetLabel: existing.name,
          property: "deleted",
          previousValue: existing.hex,
          newValue: "removed",
        }
      );
    }

    case "SAVE_SNAPSHOT": {
      const snap: DesignSnapshot = {
        id: uid(),
        name: action.name.trim() || `Version ${state.snapshots.length + 1}`,
        createdAt: new Date().toISOString(),
        selectedDirectionId: state.present.selectedDirectionId,
        themePolarity: state.present.themePolarity,
        tokenOverrides: structuredClone(state.present.tokenOverrides),
        customTokens: structuredClone(state.present.customTokens),
        elementOverrides: structuredClone(state.present.elementOverrides),
      };
      return {
        ...state,
        snapshots: [snap, ...state.snapshots].slice(0, 30),
        history: [
          {
            id: uid(),
            timestamp: snap.createdAt,
            targetType: "snapshot" as const,
            targetId: snap.id,
            targetLabel: snap.name,
            property: "snapshot",
            previousValue: "working draft",
            newValue: snap.name,
          },
          ...state.history,
        ].slice(0, 120),
        dirty: true,
      };
    }

    case "DUPLICATE_SNAPSHOT": {
      const src = state.snapshots.find((s) => s.id === action.snapshotId);
      if (!src) return state;
      const dup: DesignSnapshot = {
        ...structuredClone(src),
        id: uid(),
        name: `${src.name} (Copy)`,
        createdAt: new Date().toISOString(),
      };
      return {
        ...state,
        snapshots: [dup, ...state.snapshots].slice(0, 30),
        dirty: true,
      };
    }

    case "RESTORE_SNAPSHOT": {
      const src = state.snapshots.find((s) => s.id === action.snapshotId);
      if (!src) return state;
      return recordTx(
        state,
        {
          selectedDirectionId: src.selectedDirectionId,
          themePolarity: src.themePolarity,
          tokenOverrides: structuredClone(src.tokenOverrides),
          customTokens: structuredClone(src.customTokens),
          elementOverrides: structuredClone(src.elementOverrides),
        },
        {
          targetType: "snapshot",
          targetId: src.id,
          targetLabel: src.name,
          property: "restore",
          previousValue: state.present.selectedDirectionId,
          newValue: src.name,
        }
      );
    }

    case "UNDO": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future.slice(0, 49)],
        dirty: true,
      };
    }

    case "REDO": {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        past: [...state.past.slice(-49), state.present],
        present: next,
        future: state.future.slice(1),
        dirty: true,
      };
    }

    case "ADD_RECENT_COLOR":
      return { ...state, recentColors: pushRecent(state.recentColors, action.hex) };

    case "TOGGLE_FAVORITE_COLOR": {
      const upper = action.hex.toUpperCase();
      const exists = state.favoriteColors.includes(upper);
      return {
        ...state,
        favoriteColors: exists
          ? state.favoriteColors.filter((c) => c !== upper)
          : [upper, ...state.favoriteColors].slice(0, 24),
        dirty: true,
      };
    }

    case "MARK_SAVED":
      return { ...state, dirty: false };

    case "HYDRATE_PROJECT": {
      const p = action.project;
      const defaultElementId = p.analysis.extraction.elementTree?.[0]?.id ?? "el-header";
      return {
        present: {
          selectedDirectionId: p.selectedDirectionId,
          themePolarity: p.themePolarity,
          tokenOverrides: p.tokenOverrides ?? {},
          customTokens: p.customTokens ?? [],
          elementOverrides: p.elementOverrides ?? {},
        },
        past: [],
        future: [],
        history: p.history ?? [],
        snapshots: p.snapshots ?? [],
        selectedElementId: defaultElementId,
        selectedElementIds: [defaultElementId],
        recentColors: p.recentColors ?? [],
        favoriteColors: p.favoriteColors ?? [],
        dirty: false,
      };
    }

    default:
      return state;
  }
}
