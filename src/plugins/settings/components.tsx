import type { ReactNode } from "@vibex/react";
import logo from "../../../assets/logo.svg";
import {
    getBooleanItem, getDescription, getPivot, getSettingsScreen, getText,
    type BooleanItemProps, type PivotProps, type SettingsScreenProps, type TextProps,
} from "../../webpack/common";
import { navigate } from "../../utils/router";
import { isXWeb } from "../../xweb";
import { useXTheme } from "./theme";
import * as XWeb from "./xweb";

// Thin wrappers around X's settings components. In X's new app they render
// copies of its markup (./xweb); in the legacy app they use X's own
// components, and if X renames or removes one, the wrapper degrades to plain
// markup instead of crashing the page.

export function Screen(props: SettingsScreenProps) {
    if (isXWeb()) return <XWeb.Screen {...props} />;
    const XScreen = getSettingsScreen();
    const ref = useXTheme();
    const body = <div ref={ref} className="vx-root">{props.children}</div>;
    if (XScreen) return <XScreen {...props}>{body}</XScreen>;
    return (
        <div ref={ref} className="vx-root">
            <div className="vx-fallback-header"><h2 id="detail-header">{props.title}</h2></div>
            {props.children}
        </div>
    );
}

export function Pivot(props: PivotProps) {
    if (isXWeb()) return <XWeb.Pivot {...props} />;
    const XPivot = getPivot();
    if (XPivot) return <XPivot {...props} />;
    const href = typeof props.link === "string" ? props.link : props.link?.pathname;
    return (
        <a className="vx-fallback-row" href={href} onClick={e => {
            if (!href) return props.onPress?.();
            e.preventDefault();
            navigate(href);
        }}>
            <div>{props.label}</div>
            {props.description && <div className="vx-value" style={{ textAlign: "left" }}>{props.description}</div>}
        </a>
    );
}

export function BooleanItem(props: BooleanItemProps) {
    if (isXWeb()) return <XWeb.BooleanItem {...props} />;
    const XBool = getBooleanItem();
    if (XBool) return <XBool {...props} />;
    return (
        <label className={`vx-field${props.disabled ? " vx-disabled" : ""}`} style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{props.label}</span>
            <input type="checkbox" checked={props.checked} disabled={props.disabled}
                onChange={e => props.onChange(props.name, e.currentTarget.checked)} />
        </label>
    );
}

export function Description({ children }: { children: ReactNode }) {
    if (isXWeb()) return <XWeb.Description>{children}</XWeb.Description>;
    const XDesc = getDescription();
    if (XDesc) return <XDesc description={children} />;
    return <div className="vx-empty">{children}</div>;
}

export function Text(props: TextProps) {
    if (isXWeb()) return <span>{props.children}</span>;
    const XText = getText();
    if (XText) return <XText {...props} />;
    return <span>{props.children}</span>;
}

/* ------------------------------ our own bits ------------------------------ */

export function Icon({ path }: { path: string }) {
    return <svg className="vx-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;
}

// The VibeX logo, inlined straight from assets/logo.svg at build time (esbuild's
// text loader), so there's a single source and nothing to keep in sync.
export function Logo() {
    return <span className="vx-logo" role="img" aria-label="VibeX" dangerouslySetInnerHTML={{ __html: logo }} />;
}

export function Tag({ children, warn }: { children: ReactNode; warn?: boolean }) {
    return <span className={`vx-tag${warn ? " vx-warn" : ""}`}>{children}</span>;
}

export function Button({ kind, onClick, children }: { kind?: "primary" | "danger"; onClick(): void; children: ReactNode }) {
    return <button type="button" className={`vx-btn${kind ? ` vx-${kind}` : ""}`} onClick={onClick}>{children}</button>;
}

export function ReloadBanner() {
    return (
        <div className="vx-banner">
            <span>Some changes need a reload of X to take effect.</span>
            <Button kind="primary" onClick={() => location.reload()}>Reload</Button>
        </div>
    );
}

/** Read-only "label ……… value" row in X's pivot style. */
export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
    return <Pivot label={label} withoutArrow renderRightContent={() => <span className="vx-value">{value}</span>} />;
}
