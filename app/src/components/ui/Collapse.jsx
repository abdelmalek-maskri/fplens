import { useState } from "react";

/**
 * A panel that slides open and shut instead of popping in.
 *
 * A grid row eased between 0fr and 1fr animates to the content's real height,
 * which a height transition cannot. The content mounts on first open, so a
 * panel nobody opens costs nothing, and then stays mounted so it can slide
 * shut as well as open. While shut it is inert: out of the tab order and
 * hidden from screen readers.
 *
 * Overflow is clipped only while moving. Left clipped once open, it would cut
 * off focus rings and anything that pokes past the edge.
 *
 * min-w-0 because a grid item will not shrink below its content by default:
 * text meant to truncate pushed the panel, and a phone's page, wider instead.
 */
export default function Collapse({ open, id, className = "", children }) {
  const [seen, setSeen] = useState(open);
  const [settled, setSettled] = useState(open);
  if (open && !seen) setSeen(true);
  if (!open && settled) setSettled(false);

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
      inert={!open}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === "grid-template-rows") {
          setSettled(open);
        }
      }}
    >
      <div className={`min-h-0 min-w-0 ${open && settled ? "" : "overflow-hidden"}`}>
        {seen && (
          <div id={id} className={className}>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
