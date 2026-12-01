import React, { useEffect, useState } from 'react';
import { CheckSquare, FileText, Plus, Square, Trash2 } from 'lucide-react';
import { TodoItem } from '../types';

const NOTES_STORAGE_KEY = 'wien_commute_notes_v1';
const TODOS_STORAGE_KEY = 'wien_commute_todos_v1';

const DEFAULT_TODOS: TodoItem[] = [
  { id: 'default-1', text: 'Regenschirm & Klimaticket einpacken', done: false },
  { id: 'default-2', text: 'Abfahrt vor dem Verlassen kurz prüfen', done: true },
];

/**
 * FR-3.4: Client-Notizen / Morning-To-Do-Kachel mit lokaler Persistenz im Browser (localStorage).
 */
export const NotesTile: React.FC = () => {
  const [tab, setTab] = useState<'todos' | 'notes'>('todos');
  const [noteText, setNoteText] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTES_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [todos, setTodos] = useState<TodoItem[]>(() => {
    try {
      const raw = localStorage.getItem(TODOS_STORAGE_KEY);
      if (!raw) return DEFAULT_TODOS;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : DEFAULT_TODOS;
    } catch {
      return DEFAULT_TODOS;
    }
  });

  const [newTodo, setNewTodo] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, noteText);
    } catch {
      // Ignorieren falls Private-Browsing Storage blockiert
    }
  }, [noteText]);

  useEffect(() => {
    try {
      localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(todos));
    } catch {
      // Ignorieren falls Storage blockiert
    }
  }, [todos]);

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTodo.trim();
    if (!trimmed) return;
    setTodos((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text: trimmed, done: false },
    ]);
    setNewTodo('');
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const removeTodo = (id: string) => {
    setTodos((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <section
      aria-label="Persönliche Notizen und Morning To-Dos"
      className="rounded-2xl bg-zinc-900/85 border border-zinc-800/90 p-5 flex flex-col justify-between shadow-lg shadow-black/20 h-full"
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Lokal im Browser · Privat
            </span>
            <h2 className="text-base font-bold text-zinc-100">Morning Notizen &amp; To-Dos</h2>
          </div>

          <div className="inline-flex rounded-xl bg-zinc-950 p-0.5 border border-zinc-800">
            <button
              type="button"
              onClick={() => setTab('todos')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition cursor-pointer ${
                tab === 'todos'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>To-Dos</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition cursor-pointer ${
                tab === 'notes'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Notiz</span>
            </button>
          </div>
        </div>

        {tab === 'todos' ? (
          <div className="flex flex-col flex-1 justify-between gap-3">
            <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {todos.length === 0 ? (
                <li className="text-xs text-zinc-500 py-4 text-center">
                  Noch keine Einträge für heute.
                </li>
              ) : (
                todos.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-950/65 border border-zinc-800/80 group"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTodo(item.id)}
                      className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {item.done ? (
                        <CheckSquare
                          className="w-4 h-4 text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                      )}
                      <span
                        className={`text-xs sm:text-sm truncate ${
                          item.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTodo(item.id)}
                      aria-label={`Eintrag ${item.text} entfernen`}
                      className="text-zinc-500 hover:text-red-300 p-1 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))
              )}
            </ul>

            <form onSubmit={handleAddTodo} className="flex gap-2">
              <label htmlFor="new-todo-input" className="sr-only">
                Neues To-Do hinzufügen
              </label>
              <input
                id="new-todo-input"
                name="new-todo"
                type="text"
                value={newTodo}
                onChange={(e) => setNewTodo(e.target.value)}
                placeholder="Kurzes To-Do eingeben…"
                maxLength={100}
                className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-emerald-500/60 focus:outline-none text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500"
              />
              <button
                type="submit"
                aria-label="To-Do hinzufügen"
                className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 flex flex-col">
            <label htmlFor="morning-scratchpad" className="sr-only">
              Persönliche Notizen
            </label>
            <textarea
              id="morning-scratchpad"
              name="morning-scratchpad"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Gedanken, Einkaufsliste oder wichtige Termine für heute… (wird automatisch lokal in deinem Browser gespeichert)"
              rows={6}
              className="w-full flex-1 rounded-xl bg-zinc-950/75 border border-zinc-800 focus:border-emerald-500/60 focus:outline-none p-3 text-xs sm:text-sm text-zinc-200 placeholder:text-zinc-500 resize-none"
            />
          </div>
        )}
      </div>
    </section>
  );
};
