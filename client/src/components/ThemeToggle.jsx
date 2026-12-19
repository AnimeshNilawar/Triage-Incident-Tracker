import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { getTheme, setTheme } from '../utils/theme';

export default function ThemeToggle() {
  const [theme, setCurrent] = useState(getTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Use the ${next} theme`;
  const Icon = theme === 'dark' ? Sun : Moon;

  const toggle = () => {
    setTheme(next);
    setCurrent(next);
  };

  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={toggle}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
