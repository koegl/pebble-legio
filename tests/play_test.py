"""End-to-end test in headless Chrome with an iPhone-sized touch viewport.

Start a server first:  python3 -m http.server 8765
Then run:  uv run --no-project --with playwright tests/play_test.py
Screenshots go to tests/shots/.
"""

import time
from pathlib import Path

from playwright.sync_api import CDPSession, Page, sync_playwright

URL = "http://localhost:8765/"
SHOTS = Path(__file__).resolve().parent / "shots"
W, H = 375, 812


def touch(cdp: CDPSession, kind: str, x: float, y: float) -> None:
    points = [] if kind == "touchEnd" else [{"x": x, "y": y}]
    cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": points})


def state(page: Page) -> dict:
    return page.evaluate(
        "() => ({s: __pebble.state, army: __pebble.army, foes: __pebble.foes,"
        " x: __pebble.player.x, z: __pebble.player.z,"
        " gates: __pebble.level ? __pebble.level.gates.map(g => ({z: g.z, used: g.used, ops: g.ops})) : [],"
        " level: __pebble.save.level, coins: __pebble.save.coins})"
    )


def apply(n: int, op: dict) -> int:
    k, v = op["k"], op["v"]
    if k == "+":
        return n + v
    if k == "-":
        return max(0, n - v)
    if k == "x":
        return n * v
    return n // v


def play(page: Page, cdp: CDPSession, best: bool, shot_prefix: str) -> dict:
    """Steer by touch drags toward the best (or worst) gate of each row until the level ends."""
    finger_x = W / 2
    touch(cdp, "touchStart", finger_x, 600)
    shot_taken = False
    battle_shot = False
    while True:
        st = state(page)
        if st["s"] == "result":
            break
        if st["s"] == "battle" and not battle_shot:
            page.wait_for_timeout(600)
            page.screenshot(path=SHOTS / f"{shot_prefix}-battle.png")
            battle_shot = True
            continue
        nxt = [g for g in st["gates"] if g["used"] < 0 and g["z"] > st["z"]]
        if nxt:
            g = nxt[0]
            a, b = apply(st["army"], g["ops"][0]), apply(st["army"], g["ops"][1])
            pick_left = (a >= b) if best else (a < b)
            target = -1.2 if pick_left else 1.2
            if (
                not shot_taken
                and g["z"] - st["z"] < 9
                and len(st["gates"]) - len(nxt) >= 1
            ):
                page.screenshot(path=SHOTS / f"{shot_prefix}-run.png")
                shot_taken = True
            dx = (target - st["x"]) / (2.4 * 2.6) * W
            step = max(-25.0, min(25.0, dx))
            if abs(step) > 1:
                finger_x += step
                if finger_x < 20 or finger_x > W - 20:
                    touch(cdp, "touchEnd", 0, 0)
                    finger_x = W / 2
                    touch(cdp, "touchStart", finger_x, 600)
                    finger_x += step
                touch(cdp, "touchMove", finger_x, 600)
        time.sleep(0.03)
    touch(cdp, "touchEnd", 0, 0)
    page.wait_for_timeout(900)
    return state(page)


def main() -> None:
    SHOTS.mkdir(exist_ok=True)
    failures: list[str] = []

    def check(cond: bool, msg: str) -> None:
        print(("PASS " if cond else "FAIL ") + msg)
        if not cond:
            failures.append(msg)

    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        ctx = browser.new_context(
            viewport={"width": W, "height": H},
            device_scale_factor=3,
            is_mobile=True,
            has_touch=True,
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        )
        page = ctx.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(URL)
        page.wait_for_timeout(800)
        page.screenshot(path=SHOTS / "1-menu.png")
        check(state(page)["s"] == "menu", "starts on the title card")

        cdp = ctx.new_cdp_session(page)
        page.tap("#btn-play")
        page.wait_for_timeout(200)
        check(state(page)["s"] == "run", "Play starts a run")

        # steering by touch drag
        x0 = state(page)["x"]
        touch(cdp, "touchStart", 190, 600)
        for i in range(1, 6):
            touch(cdp, "touchMove", 190 - i * 15, 600)
        touch(cdp, "touchEnd", 0, 0)
        check(state(page)["x"] < x0 - 0.5, "dragging left moves the leader left")
        scroll = page.evaluate(
            "[window.scrollY, document.documentElement.scrollTop, visualViewport.scale]"
        )
        check(scroll == [0, 0, 1], f"no page scroll or zoom after drag ({scroll})")

        end = play(page, cdp, best=True, shot_prefix="2-level1")
        page.screenshot(path=SHOTS / "3-win-card.png")
        check(
            end["level"] == 2,
            f"winning level 1 advances to level 2 (army left {end['army']})",
        )
        check(end["coins"] > 0, f"coins awarded ({end['coins']})")
        check(
            page.is_visible("#up-start") and page.is_visible("#btn-next"),
            "result card shows upgrades and next button",
        )

        # persistence across reload
        page.reload()
        page.wait_for_timeout(600)
        st = state(page)
        check(
            st["level"] == 2 and st["coins"] == end["coins"],
            "level and coins persist after reload",
        )

        # buy an upgrade from the result card after another win
        page.tap("#btn-play")
        end2 = play(page, cdp, best=True, shot_prefix="4-level2")
        check(end2["level"] == 3, "level 2 won with best path")
        coins_before = end2["coins"]
        page.tap("#up-start")
        page.wait_for_timeout(100)
        up = page.evaluate("__pebble.save.upStart")
        check(
            up == 1 and state(page)["coins"] < coins_before,
            f"Recruits upgrade bought (coins {coins_before} -> {state(page)['coins']})",
        )
        page.tap("#btn-next")
        page.wait_for_timeout(100)
        check(
            state(page)["army"] == 8,
            f"upgraded start army is 8 ({state(page)['army']})",
        )

        # a bad path loses
        end3 = play(page, cdp, best=False, shot_prefix="5-worst")
        page.screenshot(path=SHOTS / "6-lose-card.png")
        check(end3["level"] == 3, "worst path loses and stays on level 3")
        check(page.inner_text("#btn-next") == "Retry", "loss card offers Retry")

        # difficulty ramps: rows and enemy ratio grow
        info = page.evaluate(
            "[1,5,10,20,40].map(l => { const v = __pebble.makeLevel(l); return [l, v.gates.length, v.enemies, v.best]; })"
        )
        print("levels (level, rows, enemies, best possible):", info)
        check(
            all(info[i][1] <= info[i + 1][1] for i in range(len(info) - 1)),
            "rows grow with level",
        )
        check(
            all(r[2] < r[3] for r in info), "every level is winnable on the best path"
        )

        # offline after first load
        page.wait_for_function(
            "navigator.serviceWorker.controller !== null", timeout=5000
        )
        ctx.set_offline(True)
        page.reload()
        page.wait_for_timeout(600)
        check(page.is_visible("#btn-play"), "loads offline via the service worker")
        ctx.set_offline(False)

        check(not errors, f"no page errors {errors}")
        browser.close()

    print("\nALL PASSED" if not failures else f"\n{len(failures)} FAILED")


if __name__ == "__main__":
    main()
