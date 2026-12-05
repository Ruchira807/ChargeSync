import { useRef } from 'react';

/**
 * Accessible tab list (arrow keys, Home/End). The caller renders the panel:
 *   <Tabs id="x" label="..." tabs={[{key,label,count?}]} value={v} onChange={setV} />
 *   <div role="tabpanel" id="x-panel" aria-labelledby={`x-tab-${v}`}>...</div>
 */
export default function Tabs({ id, label, tabs, value, onChange }) {
  const refs = useRef({});
  const onKeyDown = (event, index) => {
    let next = null;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    onChange(tabs[next].key);
    refs.current[tabs[next].key]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((tab, index) => {
        const selected = tab.key === value;
        return (
          <button
            key={tab.key}
            ref={(el) => (refs.current[tab.key] = el)}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.key}`}
            aria-selected={selected}
            aria-controls={`${id}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669] ${
              selected ? 'border-[#059669] text-[#059669]' : 'border-transparent text-slate-600 hover:text-[#11261F]'
            }`}
          >
            {tab.label}
            {tab.count != null && <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}