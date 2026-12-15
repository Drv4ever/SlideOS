import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/button";

/**
 * Saved chat thread switcher + New Chat / Delete actions.
 */
export function AgentHistory({
  chatId,
  currentTitle = "Current Chat",
  hasTurns = false,
  chats = [],
  running = false,
  onSelectChat,
  onNewChat,
  onDeleteChat,
}) {
  const options = [
    ...(hasTurns ? [{ id: chatId, title: currentTitle }] : []),
    ...chats.filter((c) => c.id !== chatId),
  ];

  return (
    <div className="flex items-center gap-1 min-w-0">
      <select
        aria-label="Chat thread"
        value={hasTurns ? chatId : ""}
        disabled={running || options.length === 0}
        onChange={(e) => {
          const val = e.target.value;
          if (val && val !== chatId) onSelectChat(val);
        }}
        className="h-6 max-w-[155px] truncate rounded-md border border-zinc-800 bg-zinc-900 px-1.5 text-[11px] text-zinc-200 outline-none disabled:opacity-50"
      >
        {!hasTurns && <option value="">New Chat</option>}
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.title}
          </option>
        ))}
      </select>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="New chat"
        disabled={running || !hasTurns}
        onClick={onNewChat}
        className="h-6 w-6 text-zinc-400 hover:text-white"
      >
        <Plus className="w-3.5 h-3.5" />
      </Button>

      {hasTurns && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Delete chat"
          disabled={running}
          onClick={() => onDeleteChat(chatId)}
          className="h-6 w-6 text-zinc-400 hover:text-rose-400"
        >
          <Trash2 className="w-3 h-3" />
        </Button>
      )}
    </div>
  );
}
