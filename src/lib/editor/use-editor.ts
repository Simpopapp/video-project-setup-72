import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";

import { ensureTracks } from "./project";
import { getProject, saveProject } from "./storage";
import type { Project } from "./types";

interface HistoryEntry {
  project: Project;
  label: string;
}

interface HistoryState {
  present: Project | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  loading: boolean;
  missing: boolean;
}

type Action =
  | { type: "load"; project: Project | null; past: HistoryEntry[]; future: HistoryEntry[] }
  | { type: "apply"; updater: (project: Project) => Project; label: string }
  | { type: "replace"; project: Project }
  | { type: "undo" }
  | { type: "redo" };

const HISTORY_LIMIT = 120;
/** Orçamento de caracteres por projeto no sessionStorage (o limite do navegador é ~5 MB). */
const HISTORY_BUDGET = 1_500_000;

function historyKey(projectId: string): string {
  return `fotograma.history.v1.${projectId}`;
}

function readHistory(projectId: string): {
  present: Project | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
} {
  const empty = { present: null, past: [], future: [] };
  if (typeof window === "undefined" || !window.sessionStorage) return empty;
  try {
    const raw = window.sessionStorage.getItem(historyKey(projectId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<{
      present: Project;
      past: HistoryEntry[];
      future: HistoryEntry[];
    }>;
    if (!parsed.present) return empty;
    return {
      present: parsed.present,
      past: Array.isArray(parsed.past) ? parsed.past : [],
      future: Array.isArray(parsed.future) ? parsed.future : [],
    };
  } catch {
    return empty;
  }
}

function writeHistory(
  projectId: string,
  present: Project,
  past: HistoryEntry[],
  future: HistoryEntry[],
): void {
  if (typeof window === "undefined" || !window.sessionStorage) return;
  let trimmed = past;
  while (trimmed.length > 0) {
    const payload = JSON.stringify({ present, past: trimmed, future });
    if (payload.length <= HISTORY_BUDGET) {
      try {
        window.sessionStorage.setItem(historyKey(projectId), payload);
      } catch {
        // sem espaço: o histórico continua válido em memória
      }
      return;
    }
    trimmed = trimmed.slice(Math.ceil(trimmed.length / 4));
  }
  try {
    window.sessionStorage.removeItem(historyKey(projectId));
  } catch {
    // ignora
  }
}

function reducer(state: HistoryState, action: Action): HistoryState {
  switch (action.type) {
    case "load":
      return {
        present: action.project,
        past: action.past,
        future: action.future,
        loading: false,
        missing: action.project === null,
      };
    case "apply": {
      if (!state.present) return state;
      const next = action.updater(state.present);
      if (next === state.present) return state;
      return {
        ...state,
        present: next,
        past: [
          ...state.past.slice(-HISTORY_LIMIT),
          { project: state.present, label: action.label },
        ],
        future: [],
      };
    }
    case "replace":
      return { ...state, present: action.project };
    case "undo": {
      const previous = state.past[state.past.length - 1];
      if (!previous || !state.present) return state;
      return {
        ...state,
        present: { ...previous.project, updatedAt: Date.now() },
        past: state.past.slice(0, -1),
        future: [{ project: state.present, label: previous.label }, ...state.future].slice(
          0,
          HISTORY_LIMIT,
        ),
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next || !state.present) return state;
      return {
        ...state,
        present: { ...next.project, updatedAt: Date.now() },
        past: [...state.past, { project: state.present, label: next.label }].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
      };
    }
    default:
      return state;
  }
}

/**
 * O histórico da sessão só vale se não estiver atrás do projeto salvo: outra aba
 * pode ter gravado algo mais novo, e um projeto excluído não pode voltar.
 */
export function canRestoreHistory(saved: Project | null, present: Project | null): boolean {
  return saved !== null && present !== null && present.updatedAt >= saved.updatedAt;
}

export function useEditor(projectId: string) {
  const [state, dispatch] = useReducer(reducer, {
    present: null,
    past: [],
    future: [],
    loading: true,
    missing: false,
  });
  const saveTimer = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const saved = getProject(projectId);
    if (!saved) {
      dispatch({ type: "load", project: null, past: [], future: [] });
      return;
    }
    const history = readHistory(projectId);
    const restore = canRestoreHistory(saved, history.present);
    dispatch({
      type: "load",
      project: ensureTracks(restore && history.present ? history.present : saved),
      past: restore ? history.past : [],
      future: restore ? history.future : [],
    });
  }, [projectId]);

  useEffect(() => {
    if (!state.present) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      if (state.present) saveProject(state.present);
    }, 400);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [state.present]);

  useEffect(() => {
    if (!state.present || state.loading) return;
    writeHistory(projectId, state.present, state.past, state.future);
  }, [projectId, state.present, state.past, state.future, state.loading]);

  const apply = useCallback((updater: (project: Project) => Project, label = "Editar") => {
    dispatch({ type: "apply", updater, label });
  }, []);

  const replace = useCallback((project: Project) => {
    dispatch({ type: "replace", project });
  }, []);

  const undo = useCallback(() => {
    const entry = stateRef.current.past[stateRef.current.past.length - 1];
    if (!entry) return null;
    dispatch({ type: "undo" });
    return entry.label;
  }, []);

  const redo = useCallback(() => {
    const entry = stateRef.current.future[0];
    if (!entry) return null;
    dispatch({ type: "redo" });
    return entry.label;
  }, []);

  const undoLabel = state.past[state.past.length - 1]?.label ?? null;
  const redoLabel = state.future[0]?.label ?? null;

  return useMemo(
    () => ({
      project: state.present,
      loading: state.loading,
      missing: state.missing,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      undoLabel,
      redoLabel,
      apply,
      replace,
      undo,
      redo,
    }),
    [
      state.present,
      state.loading,
      state.missing,
      state.past.length,
      state.future.length,
      undoLabel,
      redoLabel,
      apply,
      replace,
      undo,
      redo,
    ],
  );
}
