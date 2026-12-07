`evil-entry/` is an adversarial entry used to check the sandbox by hand:

```sh
cp -r test/fixtures/evil-entry entries/zz-evil && npm run build && npm run check-demos -- --all
rm -r entries/zz-evil
```

The demo check must fail with CSP and sandbox errors, and nothing may reach `evil.example`.
