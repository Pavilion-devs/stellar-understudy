// The page under test: it exposes the wallet makers' own libraries, unchanged.
import * as lobstr3 from "@lobstrco/signer-extension-api";
import * as metamask from "@metamask/connect-stellar";
import * as freighterApi from "@stellar/freighter-api";
import * as varialSdk from "@stellar/varial-sdk";
import * as stellar from "@stellar/stellar-sdk";
import * as lobstr2 from "lobstr-api-v2";

Object.assign(window, {
  libraries: { "freighter-api": freighterApi, "varial-sdk": varialSdk },
  lobstr: { "2.0.0": lobstr2, "3.0.0": lobstr3 },
  metamask,
  stellar,
});
