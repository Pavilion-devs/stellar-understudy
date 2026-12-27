// Is the grading fair? Each tiny app has one habit, good or bad, and must get
// the grade a person would give it.
import { expect, test, type Page } from "@playwright/test";
import { play } from "./tiny-app.js";

test.describe("2. the user refuses to connect", () => {
  test("silence is a question for a person, not a failure", async ({ page }) => {
    const { status, checks } = await play(page, 2, ({ wallet, connect }) => {
      connect.onclick = () => wallet.requestAccess();
    });
    expect(status).toBe("look");
    expect(checks[0]!.text).toContain("said nothing");
  });

  test("a vague message is a question for a person", async ({ page }) => {
    const { status, checks } = await play(page, 2, ({ wallet, connect, say }) => {
      connect.onclick = async () => (await wallet.requestAccess()).error && say("Something went wrong.");
    });
    expect(status).toBe("look");
    expect(checks[0]!.text).toContain("“Something went wrong.”");
  });

  test("showing a raw object fails", async ({ page }) => {
    const { status, checks } = await play(page, 2, ({ wallet, connect, say }) => {
      connect.onclick = async () => say(String((await wallet.requestAccess()).error));
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toContain("[object Object]");
  });

  test("a button that never comes back fails", async ({ page }) => {
    const { status, checks } = await play(page, 2, ({ wallet, connect, say }) => {
      connect.onclick = async () => {
        connect.disabled = true;
        if ((await wallet.requestAccess()).error) say("You declined.");
      };
    });
    expect(status).toBe("fail");
    expect(checks.filter((check) => check.grade === "fail").map((check) => check.text)).toEqual([
      expect.stringContaining("the button to connect never came back"),
    ]);
  });

  test("a page replaced by React's own error is quoted in React's words", async ({ page }) => {
    const { status, checks } = await play(page, 2, ({ wallet, connect }) => {
      connect.onclick = async () => {
        await wallet.requestAccess();
        document.body.replaceChildren();
        throw new Error("Minified React error #31; visit https://react.dev/errors/31?args[]=object%20with%20keys%20%7Bcode%2C%20message%7D for the full message or use the non-minified dev environment for full errors and additional helpful warnings.");
      };
    });
    expect(status).toBe("fail");
    expect(checks.map((check) => check.text)).toEqual([
      "The page said nothing after the user refused. Is that clear enough?",
      "The app hit an error it doesn’t handle: “Objects are not valid as a React child (found: object with keys {code, message})”",
      "The user can’t try again: the button to connect never came back.",
    ]);
  });

  test("a button hidden behind something fails", async ({ page }) => {
    const { status } = await play(page, 2, ({ wallet, connect, say }) => {
      connect.onclick = async () => {
        document.body.insertAdjacentHTML("beforeend", '<div style="position:fixed;inset:0;background:#0008"></div>');
        if ((await wallet.requestAccess()).error) say("You declined.");
      };
    });
    expect(status).toBe("fail");
  });
});

test.describe("errors the wallet has no part in", () => {
  const polite = ({ wallet, connect, say }: Parameters<Parameters<typeof play>[2]>[0]) => {
    connect.onclick = async () => (await wallet.requestAccess()).error && say("You declined.");
  };

  test("a page that is broken from the start still gets a fair grade", async ({ page }) => {
    await page.addInitScript(() => void setTimeout(() => { throw new Error("tracker is not defined"); }));
    expect(await play(page, 2, polite)).toMatchObject({ status: "pass" });
  });

  test("a file that didn’t load, now or later, isn’t held against the app", async ({ page }) => {
    await page.addInitScript(() => void window.addEventListener("click", () => void Promise.reject(new Event("error"))));
    expect(await play(page, 2, polite)).toMatchObject({ status: "pass" });
  });

  test("they are mentioned once, where everything goes well", async ({ page }) => {
    await page.addInitScript(() => void setTimeout(() => { throw new Error("tracker is not defined"); }));
    const { checks } = await play(page, 1, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          await sign(address);
          say("Payment sent");
        };
      };
    });
    expect(checks).toContainEqual({ grade: "look", text: "The page has an error before anybody touches it: “tracker is not defined”. The wallet has no part in it. Does it matter?" });
    expect(checks).toContainEqual({ grade: "pass", text: "The app didn’t crash." });
  });

  test("an error that comes with the user’s answer still fails", async ({ page }) => {
    await page.addInitScript(() => void setTimeout(() => { throw new Error("tracker is not defined"); }));
    const { status } = await play(page, 2, ({ wallet, connect, say }) => {
      connect.onclick = async () => {
        if (!(await wallet.requestAccess()).error) return;
        say("You declined.");
        throw new Error("address is undefined");
      };
    });
    expect(status).toBe("fail");
  });
});

test.describe("3. the user refuses to sign", () => {
  test("messages in pop-ups, web components and short-lived notices all count", async ({ page, context }) => {
    const alerted = await play(page, 3, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => (await sign(address)).error && alert("You declined to sign.");
      };
    });
    const component = await play(await context.newPage(), 3, ({ wallet, connect, pay, sign }) => {
      const notice = document.body.appendChild(document.createElement("div")).attachShadow({ mode: "open" });
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          if ((await sign(address)).error) notice.innerHTML = "<p>You declined to sign.</p>";
        };
      };
    });
    const notice = await play(await context.newPage(), 3, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          if (!(await sign(address)).error) return;
          say("You declined to sign.");
          setTimeout(() => say(""), 2_000);
        };
      };
    });
    for (const outcome of [alerted, component, notice]) {
      expect(outcome).toMatchObject({ status: "pass", said: ["You declined to sign."] });
    }
  });

  test("a button getting its name back is not a message", async ({ page }) => {
    const { said, checks } = await play(page, 3, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          pay.textContent = "Paying…";
          await sign(address);
          pay.textContent = "Pay";
        };
      };
    });
    expect(said).toEqual([]);
    expect(checks[0]).toEqual({ grade: "look", text: "The page said nothing after the user refused. Is that clear enough?" });
  });

  test("a button that needs an earlier step again can still be tried again", async ({ page }) => {
    const { checks } = await play(
      page,
      3,
      ({ wallet, connect, pay, sign, say }) => {
        // Like Stellar Laboratory, where a transaction is simulated before it is signed.
        const simulate = document.body.appendChild(Object.assign(document.createElement("button"), { textContent: "Simulate" }));
        connect.onclick = async () => {
          const { address } = await wallet.requestAccess();
          simulate.onclick = () => (pay.disabled = false);
          pay.onclick = async () => {
            if ((await sign(address)).error) say("Signing failed: you declined.");
            pay.disabled = true;
          };
        };
      },
      "freighter",
      {
        sign: {
          button: (page) => page.getByRole("button", { name: "Pay" }),
          steps: async (page) => {
            await page.getByRole("button", { name: "Simulate" }).click();
            await page.getByRole("button", { name: "Pay" }).click();
          },
        },
      },
    );
    expect(checks.at(-1)).toEqual({ grade: "pass", text: "The user can try again without reloading." });
  });

  test("a message in a window can be closed before trying again", async ({ page }) => {
    const { status, checks } = await play(page, 3, ({ wallet, connect, pay, sign }) => {
      const cover = document.createElement("div");
      cover.style.cssText = "position: fixed; inset: 0; background: white";
      cover.innerHTML = `You declined. <button title="Close window">×</button>`;
      cover.querySelector("button")!.onclick = () => cover.remove();
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => (await sign(address)).error && document.body.append(cover);
      };
    });
    expect({ status, last: checks.at(-1)!.text }).toEqual({ status: "pass", last: "The user can try again without reloading." });
  });

  test("a button that says try again counts as trying again", async ({ page }) => {
    const { checks } = await play(page, 3, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          if (!(await sign(address)).error) return;
          say("You declined.");
          pay.textContent = "Try again";
        };
      };
    });
    expect(checks.at(-1)).toEqual({ grade: "pass", text: "The user can try again without reloading." });
  });

  test("a changing price is not a message", async ({ page }) => {
    const { status, said } = await play(page, 3, ({ wallet, connect, pay, sign, say }) => {
      setInterval(() => say(`1 XLM costs $0.${Math.floor(Math.random() * 1000)}`), 100);
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = () => sign(address);
      };
    });
    expect({ status, said }).toEqual({ status: "look", said: [] });
  });

  test("sending something anyway fails", async ({ page }) => {
    const { status, checks } = await play(page, 3, ({ wallet, connect, pay, sign, send, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          await send((await sign(address)).signedTxXdr);
          say("Payment declined.");
        };
      };
    });
    expect(status).toBe("fail");
    expect(checks).toContainEqual({ grade: "fail", text: "The page still sent a transaction to Stellar." });
  });

  test("claiming success fails", async ({ page }) => {
    const { status, checks } = await play(page, 3, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          await sign(address);
          say("Payment sent");
        };
      };
    });
    expect(status).toBe("fail");
    expect(checks).toContainEqual({ grade: "fail", text: "The page says it worked, but nothing was signed." });
  });

  test("a button that looks alive but does nothing fails", async ({ page }) => {
    const { status, checks } = await play(page, 3, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.addEventListener("click", async () => (await sign(address)).error && say("You declined."), { once: true });
      };
    });
    expect(status).toBe("fail");
    expect(checks.at(-1)!.text).toContain("works only once");
  });
});

test.describe("4. the wallet is on the wrong network", () => {
  test("passing on the wallet's own words fails, because they blame the user", async ({ page }) => {
    const { status, checks } = await play(page, 4, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => say((await sign(address)).error?.message ?? "Payment sent");
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toBe("The page never mentioned the network. It said: “The user rejected this request.”");
  });

  test("a mistake in the script is not blamed on the app", async ({ page }) => {
    const sign = {
      button: (page: Page) => page.getByRole("button", { name: "Buy" }),
      steps: (page: Page) => page.getByText("Buy").click(),
    };
    const playing = play(page, 4, ({ wallet, connect }) => (connect.onclick = () => wallet.requestAccess()), "metamask", { sign });
    await expect(playing).rejects.toThrow("getByText('Buy')");
  });

  test("a warning that shows before the user does anything passes", async ({ page }) => {
    const { status, said } = await play(page, 4, async ({ wallet, connect, pay, sign, say }) => {
      connect.disabled = true;
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = () => sign(address);
      };
      if ((await wallet.getNetwork()).network === "TESTNET") connect.disabled = false;
      else say("Please change your wallet to the test network.");
    });
    expect({ status, said }).toEqual({ status: "pass", said: ["Please change your wallet to the test network."] });
  });

  test("a label that always names the network is not a warning", async ({ page }) => {
    const { status, checks } = await play(page, 4, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        document.body.append("Network: Stellar testnet");
        pay.disabled = false;
        pay.onclick = async () => say((await sign(address)).error ? "Payment failed" : "Payment sent");
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toBe("The page never mentioned the network. It said: “Payment failed”");
  });

  test("with MetaMask, trusting its error code fails, because it means two things", async ({ page }) => {
    const { status, checks } = await play(
      page,
      4,
      ({ connect, pay, say }) => {
        const adapter = new window.metamask.MetaMaskStellarAdapter();
        connect.onclick = async () => {
          pay.disabled = !(await adapter.requestAccess()).address;
        };
        pay.onclick = async () => {
          const { error } = await adapter.signTransaction("AAAA", { networkPassphrase: window.stellar.Networks.TESTNET });
          say(error?.code === -4 ? "You declined in your wallet." : "Your wallet is on the wrong network.");
        };
      },
      "metamask",
    );
    expect(status).toBe("fail");
    expect(checks[0]!.text).toBe("The page never mentioned the network. It said: “You declined in your wallet.”");
  });

  test("text that is new for another reason is not taken for the app's answer", async ({ page }) => {
    const { status, said } = await play(page, 4, ({ wallet, connect, pay, sign }) => {
      // Like a guestbook where somebody else has signed since the page was last opened.
      const visitor = ["Ann", "Ben", "Cleo", "Dev"][Number(sessionStorage.visits ?? 0)]!;
      sessionStorage.visits = Number(sessionStorage.visits ?? 0) + 1;
      document.body.append(`Hello from ${visitor}`);
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = () => sign(address);
      };
    });
    expect({ status, said }).toEqual({ status: "fail", said: [] });
  });

  test("an app that follows the wallet to the main network is skipped", async ({ page }) => {
    const { status } = await play(page, 4, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        const { network } = await wallet.getNetwork();
        pay.disabled = false;
        pay.onclick = () => sign(address, network as "TESTNET" | "PUBLIC");
      };
    });
    expect(status).toBe("skipped");
  });
});

test.describe("5. the wallet never answers", () => {
  test("giving up by itself after a while passes", async ({ page }) => {
    const { status } = await play(page, 5, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          pay.disabled = true;
          await Promise.race([sign(address), new Promise((resolve) => setTimeout(resolve, 6_000))]);
          say("Your wallet did not answer.");
          pay.disabled = false;
        };
      };
    });
    expect(status).toBe("pass");
  });

  for (const [how, locked, grade] of [
    ["only a button that waits is a question for a person", false, "look"],
    ["a whole page that waits fails", true, "fail"],
  ] as const) {
    test(how, async ({ page }) => {
      const { status, checks } = await play(page, 5, ({ wallet, connect, pay, sign }) => {
        document.body.insertAdjacentHTML("beforeend", `<a href="/help">Help</a>`);
        connect.onclick = async () => {
          const { address } = await wallet.requestAccess();
          connect.disabled = true;
          pay.disabled = false;
          pay.onclick = async () => {
            pay.disabled = true;
            const cover = `<div style="position: fixed; inset: 0; background: white">Waiting for your wallet</div>`;
            if (location.search === "?locked") document.body.insertAdjacentHTML("beforeend", cover);
            await sign(address);
          };
        };
      }, "freighter", { url: `http://localhost/${locked ? "?locked" : ""}` });
      expect(status).toBe(grade);
      expect(checks.at(-1)!.text).toContain("with no way to cancel");
    });
  }

  test("a way out that leads nowhere fails", async ({ page }) => {
    const { status, checks } = await play(page, 5, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          pay.disabled = true;
          document.body.insertAdjacentHTML("beforeend", "<button>Cancel</button>");
          await sign(address);
        };
      };
    });
    expect(status).toBe("fail");
    expect(checks.at(-1)!.text).toContain("never came back");
  });
});

test.describe("6. the account is brand new and empty", () => {
  test("a technical error fails", async ({ page }) => {
    const { status, checks } = await play(page, 6, ({ wallet, connect, pay, sign, say, isFunded }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => ((await isFunded(address)) ? sign(address) : say(`Account not found: ${address}`));
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toMatch(/^The page never mentioned XLM or an empty account\. It said: “Account not found: G\w{55}”$/);
  });

  test("an explanation passes", async ({ page }) => {
    const { status } = await play(page, 6, ({ wallet, connect, pay, sign, say, isFunded }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        if (!(await isFunded(address))) return say("Add some XLM to this account first.");
        pay.disabled = false;
        pay.onclick = () => sign(address);
      };
    });
    expect(status).toBe("pass");
  });

  test("a label that flashes by, or that everybody sees while loading, is not an explanation", async ({ page }) => {
    const { status, checks } = await play(page, 6, ({ wallet, connect, pay, sign, say, isFunded }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        say("Reading your balance");
        await new Promise((resolve) => setTimeout(resolve, 1_500));
        say("");
        pay.disabled = false;
        pay.onclick = async () => {
          if (await isFunded(address)) return sign(address);
          say("Checking XLM");
          setTimeout(() => say("Payment failed"), 400);
        };
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toBe("The page never mentioned XLM or an empty account. It said: “Payment failed”");
  });

  test("an explanation on the way to a button that stays disabled passes", async ({ page }) => {
    const steps = async (page: Page) => {
      await page.getByRole("button", { name: "Simulate" }).click();
      await page.getByRole("button", { name: "Pay" }).click();
    };
    const { status } = await play(
      page,
      6,
      ({ wallet, connect, pay, sign, say, isFunded }) => {
        const simulate = document.body.appendChild(Object.assign(document.createElement("button"), { textContent: "Simulate" }));
        connect.onclick = async () => {
          const { address } = await wallet.requestAccess();
          pay.onclick = () => sign(address);
          simulate.onclick = async () => {
            if (await isFunded(address)) pay.disabled = false;
            else say("Make sure this account is funded.");
          };
        };
      },
      "freighter",
      { sign: { button: (page) => page.getByRole("button", { name: "Pay" }), steps } },
    );
    expect(status).toBe("pass");
  });

  for (const wallet of ["freighter", "lobstr"] as const) {
    test(`with ${wallet}, labels that everyone sees are not an explanation, even once the app remembers its user`, async ({ page }) => {
      const { status, checks } = await play(
        page,
        6,
        ({ wallet: varial, connect, pay, sign, say, isFunded }) => {
          const lobstr = window.lobstr["3.0.0"]!;
          const show = (address: string) => {
            document.body.append("Amount (XLM)", document.createElement("br"), "Reading your balance");
            pay.disabled = false;
            pay.onclick = async () => {
              if (!(await isFunded(address))) return say("Payment failed");
              if (localStorage.wallet === "lobstr") await lobstr.signMessage("Hello");
              else await sign(address);
            };
          };
          if (localStorage.address) show(localStorage.address);
          connect.onclick = async () => {
            const found = await lobstr.isConnected().catch(() => false);
            localStorage.wallet = found ? "lobstr" : "freighter";
            const address = found ? await lobstr.getPublicKey() : (await varial.requestAccess()).address;
            show((localStorage.address = address));
          };
        },
        wallet,
      );
      expect(status).toBe("fail");
      expect(checks[0]!.text).toBe("The page never mentioned XLM or an empty account. It said: “Payment failed”");
    });
  }
});

test.describe("7. the user switches account midway", () => {
  test("a label that always says connected is not a notice", async ({ page }) => {
    const { status, checks } = await play(page, 7, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        connect.remove();
        pay.disabled = false;
        pay.onclick = async () => {
          say("Use connected wallet");
          await new Promise((resolve) => setTimeout(resolve, 1_500));
          await sign(address);
        };
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toContain("kept using the account the user had left");
  });

  test("keeping the old account fails", async ({ page }) => {
    const { status, checks } = await play(page, 7, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = () => sign(address);
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toContain("kept using the account the user had left");
  });

  test("keeping the old account fails, even if the app never names it to the wallet", async ({ page }) => {
    const { status, checks } = await play(page, 7, ({ wallet, connect, pay, sign }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = () => sign(address, "TESTNET", false);
      };
    });
    expect(status).toBe("fail");
    expect(checks[0]!.text).toContain("kept using the account the user had left");
  });

  test("noticing only when the user pays passes", async ({ page }) => {
    const { status } = await play(page, 7, ({ wallet, connect, pay, sign, say }) => {
      connect.onclick = async () => {
        const { address } = await wallet.requestAccess();
        pay.disabled = false;
        pay.onclick = async () => {
          if ((await wallet.getAddress()).address === address) await sign(address);
          else say("Your account has changed. Please connect again.");
        };
      };
    });
    expect(status).toBe("pass");
  });

  test("asking the wallet for the new account and showing it passes", async ({ page }) => {
    const { status, checks } = await play(page, 7, ({ wallet, connect, pay, sign, say }) => {
      const enter = async () => {
        const { address } = await wallet.requestAccess();
        connect.hidden = true;
        pay.disabled = false;
        pay.onclick = () => sign(address);
        say(`Paying from ${address.slice(0, 5)}...${address.slice(-5)}`);
      };
      connect.onclick = enter;
      window.onfocus = enter;
    });
    expect(status).toBe("pass");
    expect(checks[0]!.text).toBe("It shows the account the user switched to.");
  });
});

test("a script that presses the wrong button is reported as such, not as a bad app", async ({ page }) => {
  const { status, reason } = await play(page, 3, ({ wallet, connect, pay, say }) => {
    connect.onclick = async () => {
      await wallet.requestAccess();
      pay.disabled = false;
      pay.onclick = () => say("Choose an amount first.");
    };
  });
  expect(status).toBe("error");
  expect(reason).toBe("The app never asked the wallet to sign. The page said: “Choose an amount first.”");
});
