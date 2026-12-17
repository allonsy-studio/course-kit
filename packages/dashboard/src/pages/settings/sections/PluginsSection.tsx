/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { useState } from "react";
import { matches } from "../model/search.js";
import { useApplyPackUpdate, useSetPluginEnabled } from "../api/queries.js";
import { Icon } from "../components/Icon.js";
import { Switch } from "../components/Switch.js";
import type { CollegePack, Plugin } from "../api/types.js";

export const pluginMatches = (query: string, p: Plugin) => matches(query, "plugin", p.name, p.source, p.version);
export const packMatches = (query: string, p: CollegePack) => matches(query, "college pack", p.name, p.update ? "update available" : undefined);

interface PluginsSectionProps {
	plugins: Plugin[];
	packs: CollegePack[];
	query: string;
}

/** What is installed and on, where it came from, and college pack updates. */
export function PluginsSection({ plugins, packs, query }: PluginsSectionProps) {
	const toggle = useSetPluginEnabled();
	const apply = useApplyPackUpdate();
	const [reviewing, setReviewing] = useState<string | null>(null);
	const [status, setStatus] = useState("");
	const shownPlugins = plugins.filter((p) => pluginMatches(query, p));
	const shownPacks = packs.filter((p) => packMatches(query, p));

	const onToggle = async (plugin: Plugin, enabled: boolean) => {
		try {
			await toggle.mutateAsync({ id: plugin.id, enabled });
			setStatus(`${plugin.name} turned ${enabled ? "on" : "off"}.`);
		} catch {
			setStatus(`Could not turn ${plugin.name} ${enabled ? "on" : "off"}. Try again.`);
		}
	};

	const onApply = async (pack: CollegePack) => {
		await apply.mutateAsync(pack.id);
		setReviewing(null);
		setStatus(`${pack.name} updated to version ${pack.update?.version}.`);
	};

	return (
		<>
			{shownPlugins.length > 0 && (
				<table className="ck-table">
					<caption>Plugins</caption>
					<thead>
						<tr>
							<th scope="col">Plugin</th>
							<th scope="col">Version</th>
							<th scope="col">Source</th>
							<th scope="col">On</th>
						</tr>
					</thead>
					<tbody>
						{shownPlugins.map((p) => (
							<tr key={p.id}>
								<th scope="row" id={`plugin-${p.id}`}>
									{p.name}
								</th>
								<td>{p.version}</td>
								<td>{p.source}</td>
								<td>
									{p.needsCore ? (
										<span className="ck-inline">
											<Icon name="alert" size={16} /> Needs core {p.needsCore}
										</span>
									) : (
										<Switch checked={p.enabled} onChange={(on) => onToggle(p, on)} labelledBy={`plugin-${p.id}`} />
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			{shownPacks.length > 0 && (
				<table className="ck-table">
					<caption>College packs</caption>
					<thead>
						<tr>
							<th scope="col">College pack</th>
							<th scope="col">Version</th>
							<th scope="col">Last term</th>
							<th scope="col">Status</th>
						</tr>
					</thead>
					<tbody>
						{shownPacks.map((p) => (
							<tr key={p.id}>
								<th scope="row">{p.name}</th>
								<td>{p.version}</td>
								<td>{p.lastTerm}</td>
								<td>
									{p.update ? (
										<span className="ck-inline ck-inline--spread">
											<span>Version {p.update.version} available</span>
											<button type="button" className="ck-button" aria-expanded={reviewing === p.id} aria-controls={`pack-${p.id}-review`} onClick={() => setReviewing(reviewing === p.id ? null : p.id)}>
												Review update
											</button>
										</span>
									) : (
										"Up to date"
									)}
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			{shownPacks.map(
				(p) =>
					p.update &&
					reviewing === p.id && (
						<div key={p.id} id={`pack-${p.id}-review`} className="ck-callout" role="group" aria-labelledby={`pack-${p.id}-review-h`}>
							<h3 id={`pack-${p.id}-review-h`}>
								{p.name}, version {p.version} to {p.update.version}
							</h3>
							<ul>
								{p.update.changes.map((c) => (
									<li key={c}>{c}</li>
								))}
							</ul>
							<p className="ck-hint">Current offerings ask before taking the new values. Finished offerings keep what they ran under.</p>
							<div className="ck-actions">
								<button type="button" className="ck-button" onClick={() => setReviewing(null)}>
									Not now
								</button>
								<button type="button" className="ck-button ck-button--primary" onClick={() => onApply(p)} disabled={apply.isPending}>
									Update to version {p.update.version}
								</button>
							</div>
						</div>
					),
			)}
			{!shownPlugins.length && !shownPacks.length && <p className="ck-empty">No plugins or packs match “{query}”.</p>}
			<p className="ck-hint">A plugin is code that runs on this computer. Install only ones you trust.</p>
			<p className="ck-status" role="status">
				{status}
			</p>
		</>
	);
}
