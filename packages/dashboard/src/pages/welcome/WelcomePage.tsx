/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Link } from "react-router";

import { reason, type WorkspaceWarning } from "../../api/client.js";
import { useSetupStatus } from "../../api/queries.js";
import { Icon } from "../../shell/icons.js";
import { LoadingStatus } from "../../shell/LoadingStatus.js";
import { PageHeading } from "../../shell/PageHeading.js";
import { focusPageHeading } from "../../shell/RouteFocus.js";
import { isSetupDone, nextStep } from "./model.js";
import { SetupCard } from "./SetupCard.js";
import { SetupProgress } from "./SetupProgress.js";
import "./welcome.css";

/** First page of a new workspace: three starting points, what is done and what is left. */
export function WelcomePage() {
	const setup = useSetupStatus();
	// The error gives way to the skeleton at once, so focus moves before the button goes.
	const onRetry = () => {
		focusPageHeading();
		void setup.refetch();
	};
	const done = setup.data ? isSetupDone(setup.data.steps) : false;
	return (
		<>
			<PageHeading title="Welcome to course-kit" lede={done ? "Setup is done. You can change any of it here or in Settings." : "Three starting points. Any order works, and everything can change later."} />
			{setup.isPending && <WelcomeLoading />}
			{setup.isError && <WelcomeError reason={reason(setup.error)} onRetry={onRetry} />}
			{setup.data && (
				<>
					{setup.data.warnings.map((warning) => (
						<WarningCallout key={warning.what} warning={warning} />
					))}
					<section className="ck-welcome-setup" aria-label="Setup steps">
						<SetupProgress steps={setup.data.steps} />
						<ul className="ck-welcome-setup__cards">
							{setup.data.steps.map((step) => (
								<SetupCard key={step.key} step={step} isNext={step.key === nextStep(setup.data.steps)} />
							))}
						</ul>
					</section>
					{done && (
						<p>
							<Link to="/" className="ck-button ck-button--primary">
								Go to the dashboard
							</Link>
						</p>
					)}
				</>
			)}
			<section className="ck-box ck-welcome-other" aria-labelledby="welcome-other">
				<p id="welcome-other">Picking up someone else&rsquo;s course, or moving computers?</p>
				<div className="ck-welcome-other__actions">
					<Link to="/workflows/adopt" className="ck-button">
						Adopt a course
					</Link>
					<Link to="/workflows/restore" className="ck-button">
						Restore a backup
					</Link>
				</div>
			</section>
		</>
	);
}

/** Skeleton cards; after two seconds a polite live region says what is loading. */
function WelcomeLoading() {
	return (
		<div className="ck-welcome-loading">
			<div className="ck-welcome-loading__cards" aria-hidden="true">
				<span />
				<span />
				<span />
			</div>
			<LoadingStatus text="Loading your setup…" />
		</div>
	);
}

function WelcomeError({ reason, onRetry }: { reason: string; onRetry: () => void }) {
	return (
		<div role="alert" className="ck-callout ck-callout--error">
			<p>
				<strong>
					<Icon name="warning" label="Error" /> Couldn&rsquo;t read your workspace.
				</strong>{" "}
				Nothing was changed. {reason}
			</p>
			<button type="button" className="ck-button" onClick={onRetry}>
				Try again
			</button>
		</div>
	);
}

/** Where each folder is changed. */
const MOVE = {
	workspace: { folder: "Your workspace", to: "/workflows/move-workspace", action: "Move it", label: "Move it: move the workspace folder" },
	"private-data": { folder: "Your private data folder", to: "/settings", action: "Change it in Settings", label: "Change it in Settings: the private data folder" },
};

function WarningCallout({ warning }: { warning: WorkspaceWarning }) {
	const move = MOVE[warning.what];
	const id = `warning-${warning.what}`;
	return (
		<section className="ck-callout ck-callout--warning" aria-labelledby={id}>
			<h2 id={id}>
				<Icon name="warning" label="Warning" /> {move.folder} is in a cloud-sync folder
			</h2>
			<p>
				It is in <code>{warning.folder}</code>, which {warning.service} syncs. Sync tools can copy the private database while it is being written and damage it, and they send student records to the sync service.
			</p>
			<p>
				<Link to={move.to} className="ck-button" aria-label={move.label}>
					{move.action}
				</Link>
			</p>
		</section>
	);
}
