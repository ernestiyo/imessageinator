import { X } from 'lucide-react';
import { useApp } from './context';
import { Button } from './controls';

export function PanelHead({ title }: { title: string }) {
  const { openPanel } = useApp();
  return (
    <header className="panel-head">
      <h2 tabIndex={-1}>{title}</h2>
      <Button variant="ghost" icon={<X />} onClick={() => openPanel('chat')}>Close</Button>
    </header>
  );
}
