/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { Navigate } from "react-router";

import { useSetupStatus } from "../../api/queries.js";
import { NotBuiltYet } from "../NotBuiltYet.js";
import { isSetupDone } from "../welcome/model.js";

/**
 * The home route. Until setup is done it sends people to Welcome; after that it is the Instructor Dashboard, a placeholder
 * until plan branch 11.
 */
export function HomePage() {
	const setup = useSetupStatus();
	if (setup.isPending) {
		return (
			<p role="status" className="ck-muted">
				Loading…
			</p>
		);
	}
	if (setup.data && !isSetupDone(setup.data.steps)) {
		return <Navigate to="/welcome" replace />;
	}
	return <NotBuiltYet title="Dashboard" />;
}
