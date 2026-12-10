# Arctis mobile guide (Android)

Arctis is a testnet demo. Tokens have no real value. Never send real funds.

## What you need

- An Android phone with the MetaMask app, or the Brave browser.
- Test funds: free USDC for Arc Testnet from https://faucet.circle.com (select Arc Testnet). Arc uses USDC for gas. For Ethereum Sepolia you also need a little Sepolia ETH from a Sepolia faucet, but only to send tokens back from Sepolia.

## Open the app in a wallet browser

Chrome and most mobile browsers have no wallet, so Arctis shows "No browser wallet found". Use one of these:

**MetaMask app**
1. Open MetaMask and finish setup. Use a test-only account.
2. Tap the browser icon (or the in-app browser) and enter the Arctis address.
3. Or, in Chrome, open Arctis, tap Connect wallet, then "Open in MetaMask app".

**Brave**
1. Open Brave, go to Settings, Brave Wallet, and create or import a test wallet.
2. Open the Arctis address in Brave. The wallet appears in the connect list.

## Add Arc Testnet

In MetaMask: Settings, Networks, Add network. Use the RPC `https://rpc.testnet.arc.io`. Arctis also asks your wallet to switch networks when it needs to, so approve the prompt when it appears.

## Use Arctis

1. Tap **Connect wallet** and pick your wallet. Approve the connection.
2. Tap **Sign in**. You sign a message. This is free and sends no transaction.
3. Tap **Create asset**. Choose Community or Real-world asset, enter name, symbol, decimals and an image, then confirm. Your wallet asks for one transaction on Arc.
4. Open the asset and tap **Mint** to create supply for yourself. Only the wallet that launched the asset can mint.
5. Under Networks, tap **Enable** on Ethereum Sepolia. This costs Circle's fee in USDC on Arc, shown before you confirm. Circle delivers the deployment, normally within a few minutes.
6. Tap **Transfer**, choose a route, amount and recipient. Review the fee, approve, then confirm the burn. The progress screen follows the transfer to its mint.
7. Switch language with the button in the header (हिं or EN), and light or dark theme with the sun or moon.

## If something goes wrong

- **"hasn't caught up with your approval"**: the network node was a moment behind. Nothing was burned. Wait a few seconds and tap try again.
- **A transfer shows pending for a long time**: Ethereum Sepolia needs about 15 to 20 minutes to finalise. Leave the page open or come back and open the asset. Interrupted transfers resume from where they stopped.
- **The wallet is not listed**: reload inside the wallet's own browser.
- **Sign-in fails**: make sure you opened the real Arctis address and your phone's clock is correct.
- Networks other than Arc Testnet and Ethereum Sepolia are marked experimental. They are not yet tested onchain.
