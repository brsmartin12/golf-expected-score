/**
 * The app's navigation: two tabs, at the bottom on a phone and along the top
 * on a desktop.
 *
 * Bottom on a phone because the calculator gets used at the course, often
 * one-handed — the bottom of the screen is where a thumb reaches. On a desktop
 * there is no thumb, and a full-width bar pinned to the bottom of a 24-inch
 * screen makes the app look like an enormous phone. The move is done in CSS
 * with `order`, not with two components: same markup, one media query.
 *
 * `NavLink` is React Router's link that knows whether it is the current route.
 * It hands `isActive` to a className function, which is how the current tab
 * lights up without any state of our own.
 */
import { NavLink } from "react-router-dom";

const TABS = [
  {
    to: "/",
    label: "Calculator",
    // Icons are inline SVG rather than an icon font or emoji: they scale, they
    // recolour with currentColor, and they add no network request.
    icon: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" />
      </>
    ),
  },
  {
    to: "/courses",
    label: "Courses",
    // A flag on a green.
    icon: <path d="M7 21V4l10 4-10 4M4 21h12" />,
  },
];

export default function Nav() {
  return (
    <nav className="nav">
      {TABS.map(({ to, label, icon }) => (
        <NavLink
          key={to}
          to={to}
          // `end` stops "/" matching every route — without it the Calculator tab would
          // stay lit on every screen, since every path starts with "/".
          end={to === "/"}
          className={({ isActive }) => `nav__tab${isActive ? " nav__tab--on" : ""}`}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            {icon}
          </svg>
          <span className="nav__label">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
