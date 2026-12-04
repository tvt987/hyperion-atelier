import type { CopyBundle } from "../data/i18n";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  copy: CopyBundle;
}

export default function ShortcutsModal({ open, onClose, copy }: ShortcutsModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="shortcuts-modal-title" className="modal-title">
              {copy.shortcutsModal.title}
            </h2>
            <p className="modal-subtitle">{copy.shortcutsModal.subtitle}</p>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {copy.actions.close}
          </button>
        </div>

        <ul className="shortcuts-list">
          {copy.shortcutsModal.items.map((item) => (
            <li key={item.key} className="shortcut-row">
              <kbd className="kbd-badge">{item.key}</kbd>
              <span>{item.desc}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
