/**
 * Copyright 2026 Allons-y Studio
 * SPDX-License-Identifier: MPL-2.0
 */

import { createContext, useContext } from "react";

import { Icon } from "./icons.js";

/** Whether the local server has turned this page away. */
export const SignedOutContext = createContext(false);

/** Says how to sign in again. The page below stays, so unsaved edits are not lost. */
export function SignedOut() {
	if (!useContext(SignedOutContext)) return null;
	return (
		<div role="alert" className="ck-signed-out">
			<p>
				<strong>
					<Icon name="warning" label="Warning" /> This page is signed out.
				</strong>{" "}
				course-kit makes a new link each time it starts. Open the link shown in your terminal, then come back here and carry on. Nothing on this page is lost while it stays open.
			</p>
		</div>
	);
}
