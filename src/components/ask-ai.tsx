import { Icon } from "@/components/icon";
import styles from "./ask-ai.module.css";

/** "Ask AI" row: opens popular assistants with a ready-made question (no API calls, no tracking). */
export function AskAi({ prompt, className }: { prompt: string; className?: string }) {
  const q = encodeURIComponent(prompt);
  const links = [
    { name: "ChatGPT", href: `https://chatgpt.com/?q=${q}` },
    { name: "Claude", href: `https://claude.ai/new?q=${q}` },
    { name: "Perplexity", href: `https://www.perplexity.ai/search?q=${q}` },
    { name: "Grok", href: `https://grok.com/?q=${q}` },
  ];
  return (
    <nav className={`${styles.row} ${className ?? ""}`} aria-label="Ask an AI assistant">
      <span className={styles.label}><Icon name="sparkles" size={14} />Get an AI summary</span>
      {links.map((l) => (
        <a key={l.name} href={l.href} target="_blank" rel="noopener noreferrer nofollow">{l.name}</a>
      ))}
    </nav>
  );
}
