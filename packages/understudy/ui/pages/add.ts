import { html, type Html } from "../html.js";
import { icon } from "../icons.js";
import { copyable } from "../parts.js";
import { PICTURES } from "../pictures.js";

/** Another app, in another folder. The page moves on by itself once the command has run there. */
export const add = (): Html => html`<div class="alone">
  ${PICTURES.add()}
  <h1>Run this in your app’s folder</h1>
  <p>This page moves on by itself. There is no account to make, and your code and results stay on your computer.</p>
  ${copyable("npx stellar-understudy", true)}
  <p class="standby" role="status">${icon("wait")}Waiting for you to run it</p>
</div>`;
