// VibeX's settings in X's new app (x-web). X's settings there are a modal
// whose pages are registered inside closures, so VibeX can't add pages to
// it; instead it adds its own route (/settings/vibex/...) that renders in
// X's main column, and a "VibeX" entry to the modal's list of categories.
//
// The building blocks below copy X's own markup and Tailwind classes, so
// they look and theme exactly like X's settings rows.
import type { ReactNode } from "@vibex/react";
import { addElementHook, createXElement, xweb } from "../../xweb";
import { addRoute, usePathname } from "../../xweb/routes";
import { navigate } from "../../utils/router";
import type { BooleanItemProps, PivotProps, SettingsScreenProps } from "../../webpack/common";
import { icons } from "./icons";

const ARROW_LEFT = "m12.41 6-5 5H20v2H7.41l5 5L11 19.41 3.59 12 11 4.59z";
const CHEVRON_RIGHT = "M8.59 4.59 10 3.17 18.83 12 10 20.83l-1.41-1.42L16 12z";

function Svg({ path, className }: { path: string; className?: string }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" className={className}>
            <path d={path} />
        </svg>
    );
}

/** Page frame: X's sticky page header (back button + title), then the content. */
export function Screen({ title, backLocation, children }: SettingsScreenProps) {
    const back = () => {
        if (backLocation) navigate(backLocation);
        else if (history.length > 1) history.back();
        else navigate("/home");
    };
    return (
        <div className="vx-root vx-xweb flex grow flex-col">
            <header data-page-header="" className="x-page-header-surface sticky top-0 z-20 -mt-(--x-page-header-inset-top,0px) pt-(--x-page-header-inset-top,0px)">
                <div className="grid h-[53px] grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-3 px-4 sm:gap-2 sm:px-2">
                    <div className="flex items-center">
                        <button
                            data-slot="xds-button"
                            aria-label="Back"
                            type="button"
                            onClick={back}
                            className="group x-button transition-colors text-body [&_svg:not([class*='size-'])]:size-5 text-primary hover:bg-btn-ghost-hover aria-expanded:bg-btn-ghost-hover active:bg-btn-ghost-pressed px-0 [&_svg]:transition-transform [&_svg]:duration-200 group-hover:[&_svg]:scale-110 size-9 min-w-9 shrink-0"
                            style={{ borderRadius: 9999 }}
                        >
                            <span className="x-button-slot"><Svg path={ARROW_LEFT} className="rtl:-scale-x-100" /></span>
                        </button>
                    </div>
                    <h1 className="max-w-full text-headline2 font-bold text-primary text-center truncate">{title}</h1>
                    <div className="flex items-center justify-end gap-1" />
                </div>
            </header>
            <div className="pb-16">{children}</div>
        </div>
    );
}

const ROW = "mx-1 flex min-h-11 w-[calc(100%---spacing(2))] items-center gap-4 rounded-lg ps-3 pe-4 py-2.5 text-start transition-[background-color] duration-150 ease-out hover:bg-black-04 active:bg-black-06 active:duration-0 aria-[current=page]:bg-black-06 dark:hover:bg-white-06 dark:active:bg-white-08 dark:aria-[current=page]:bg-white-08 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:opacity-50 motion-reduce:transition-none";

/** X's settings row: optional icon, label and description, value or chevron. */
export function Pivot({ label, description, link, onPress, withoutArrow, disabled, thumbnail, renderRightContent }: PivotProps) {
    const href = typeof link === "string" ? link : link?.pathname;
    const external = typeof link === "object" && link?.external;
    const right = renderRightContent?.();
    const body = <>
        <span className="flex min-w-0 items-start gap-4 flex-1">
            {thumbnail && <span className="vx-thumb flex h-5 w-6 shrink-0 items-center justify-center text-primary">{thumbnail}</span>}
            <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="max-w-full text-body font-medium text-primary">{label}</span>
                {description && <span className="max-w-full text-subtext2 font-normal text-secondary">{description}</span>}
            </span>
        </span>
        {right != null && <span className="min-w-0 shrink-0 text-body text-secondary text-end">{right}</span>}
        {!withoutArrow && (href || onPress) && (
            <span className="flex size-6 shrink-0 items-center justify-end">
                <Svg path={CHEVRON_RIGHT} className="text-tertiary size-5 rtl:-scale-x-100" />
            </span>
        )}
    </>;
    if (href) {
        return (
            <a href={href} className={ROW} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}
                aria-disabled={disabled || undefined}
                onClick={e => {
                    if (external || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    if (!disabled) navigate(href);
                }}>
                {body}
            </a>
        );
    }
    if (onPress) return <button type="button" className={ROW} disabled={disabled} onClick={onPress}>{body}</button>;
    return <div className={ROW.replace(/\S*(hover|active):\S+/g, "")}>{body}</div>;
}

/** X's switch row (Base UI switch markup), with help text underneath. */
export function BooleanItem({ name, label, helpText, checked, disabled, onChange }: BooleanItemProps) {
    const toggle = () => { if (!disabled) onChange(name, !checked); };
    const state = { [checked ? "data-checked" : "data-unchecked"]: "", ...(disabled ? { "data-disabled": "" } : {}) };
    const id = `vx-switch-${name}`;
    return <>
        <div className="flex min-h-12 items-center gap-4 px-4 py-3">
            <label htmlFor={id} className="flex min-w-0 flex-1 cursor-pointer select-none" onClick={e => { e.preventDefault(); toggle(); }}>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="max-w-full text-body font-medium text-primary wrap-break-word">{label}</span>
                </span>
            </label>
            <span
                id={id}
                {...state}
                role="switch"
                aria-checked={checked}
                aria-disabled={disabled || undefined}
                tabIndex={disabled ? -1 : 0}
                onClick={toggle}
                onKeyDown={e => {
                    if (e.key !== " " && e.key !== "Enter") return;
                    e.preventDefault();
                    toggle();
                }}
                className="group/switch outline-focus inline-flex cursor-pointer items-center rounded-full hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 data-disabled:cursor-not-allowed data-disabled:opacity-50"
            >
                <span className="relative flex shrink-0 items-center rounded-full bg-neutral-500 transition-colors duration-200 h-[20px] w-[34px] group-data-[checked]/switch:bg-btn-brand">
                    <span className="pointer-events-none block rounded-full bg-white shadow-xs transition-transform duration-200 size-[16px] translate-x-[2px] group-data-[checked]/switch:translate-x-[16px] rtl:-translate-x-[2px] rtl:group-data-[checked]/switch:-translate-x-[16px]" />
                </span>
            </span>
        </div>
        {helpText && (
            <div className="-mt-1 px-4 pe-14 pb-3">
                <div className="max-w-full text-subtext2 font-normal text-secondary">{helpText}</div>
            </div>
        )}
    </>;
}

export function Description({ children }: { children: ReactNode }) {
    return <div className="px-4 py-3"><div className="max-w-full text-subtext2 font-normal text-secondary">{children}</div></div>;
}

/* ---------------------------------- routing --------------------------------- */

export const BASE = "/settings/vibex";

export interface XWebPages {
    HomePage(props: any): ReactNode;
    AboutPage(props: any): ReactNode;
    PluginsPage(props: any): ReactNode;
    PluginPage(props: any): ReactNode;
    ThemesPage(props: any): ReactNode;
}

/** One catch-all route under /settings/vibex, dispatching on the rest of the path. */
export function addSettingsRoutes(pages: XWebPages) {
    function VibeXSettings() {
        const path = usePathname();
        const rest = path.slice(BASE.length).replace(/^\/|\/$/g, "").split("/");
        const props = { location, match: { params: { name: rest[1] ?? "" } } };
        if (rest[0] === "about") return <pages.AboutPage {...props} />;
        if (rest[0] === "themes") return <pages.ThemesPage {...props} />;
        if (rest[0] === "plugins" && rest[1]) return <pages.PluginPage key={rest[1]} {...props} />;
        if (rest[0] === "plugins") return <pages.PluginsPage {...props} />;
        return <pages.HomePage {...props} />;
    }
    addRoute("settings/vibex/$", VibeXSettings, {
        staticData: { sidebarScreen: true, hideMobileTopBar: true },
        head: () => ({ meta: [{ title: "VibeX / X" }] }),
    });
}

/* ------------------------------ settings modal ------------------------------ */

function VibeXIcon({ className }: { className?: string }) {
    return <Svg path={icons.plugin} className={className} />;
}

/**
 * Adds "VibeX" after "Additional resources" in the settings modal's list of
 * categories, as a copy of X's own entry pointing at /settings/vibex.
 */
export function addSettingsEntry() {
    return addElementHook((type, props, key) => {
        if (type !== "li" || props.className !== "mt-1 first:mt-0") return;
        const link = props.children;
        if (link?.props?.to !== "/settings/about" || !xweb.jsxRuntime) return;
        const ours = createXElement("li", {
            className: props.className,
            children: createXElement(link.type, {
                ...link.props,
                to: BASE,
                label: "VibeX",
                description: undefined,
                value: undefined,
                icon: VibeXIcon,
                current: false,
            }),
        }, BASE);
        return createXElement(xweb.jsxRuntime.Fragment, {
            children: [createXElement("li", props, "/settings/about"), ours],
        }, key);
    });
}
