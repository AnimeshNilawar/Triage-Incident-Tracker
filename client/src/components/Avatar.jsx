function initials(name) {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
  return letters.map((word) => [...word][0] ?? '').join('').toUpperCase();
}

// Decorative: always show the name in text next to it.
export default function Avatar({ name }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(name || '?')}
    </span>
  );
}
