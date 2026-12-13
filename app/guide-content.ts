/**
 * Copyright 2026 Circle Internet Group, Inc.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

// The How to Use guide, in both languages. Plain text only: each section is a title, a short
// intro and numbered steps, so it reads the same on a phone and on a desktop.

import type { Locale } from "./i18n";

export type GuideSection = { id: string; title: string; intro?: string; steps: string[] };

export type Guide = {
  title: string;
  intro: string;
  testnetNote: string;
  sections: GuideSection[];
};

const en: Guide = {
  title: "How to use Arctis",
  intro: "Create a token on Arc Testnet, mint it, and move it to another test network. Everything here uses test funds with no real value.",
  testnetNote: "Arctis is an independent testnet demo and not an official Circle product. Never send real funds.",
  sections: [
    {
      id: "wallet",
      title: "1. Connect a wallet",
      intro: "You need a wallet app or browser extension, and a little test USDC on Arc Testnet to pay for gas.",
      steps: [
        "On a computer, install a wallet extension such as MetaMask, Rabby or Brave Wallet, then open Arctis in the same browser. It appears in the wallet list by itself.",
        "On Android or iOS, either open Arctis inside your wallet app's browser (MetaMask, Trust Wallet, Coinbase Wallet, Brave), or press Connect wallet and choose your wallet or WalletConnect. The wallet app opens and asks you to approve.",
        "Press Connect wallet, pick your wallet, then press Sign in and approve the message. Signing is free and sends no transaction.",
        "Open the wallet panel (your address at the top) to see your balance, switch network, copy your address or disconnect.",
        "Need test funds? Use the Get test funds button in the wallet panel. On Arc, USDC is both your gas and your balance.",
      ],
    },
    {
      id: "create",
      title: "2. Create a token",
      steps: [
        "Press Create asset. Choose Community Token, or Demo Real-World Asset for a demo with issuer details.",
        "Fill in the name, symbol, description (the counter shows how many characters are left), decimals and a logo. The logo is read the moment you pick it, so it survives a trip to your wallet app.",
        "Choose the initial supply. Start with zero and mint later, or pick a quantity to mint right after launch. Quick amounts are 1,000, 100,000, 1,000,000, 10,000,000 and 1,000,000,000.",
        "Press Review. Check the starting supply (always zero), the initial mint, the supply after it, the fees and the number of wallet confirmations.",
        "Press Launch asset. Your wallet is asked to switch to Arc Testnet first. Approve the switch, then approve the deployment.",
        "When the token is live you see its contract address and an explorer link.",
      ],
    },
    {
      id: "mint",
      title: "3. Mint tokens",
      intro: "Minting creates new supply. Only the wallet that launched the token can mint, and only on Arc Testnet.",
      steps: [
        "If you chose an initial quantity, the mint step opens by itself after the deployment. Review it and confirm in your wallet. Nothing is minted until you confirm.",
        "Otherwise open the asset and press Mint tokens. Enter the recipient and the amount, then review.",
        "Confirm in your wallet. You see the transaction hash and an explorer link once it is sent.",
        "If a mint is interrupted, reopen the asset. Arctis checks the chain first and never sends the same mint twice.",
        "The token has no maximum supply. CCTP's transfer rate limit only caps how much one transfer between networks can move.",
      ],
    },
    {
      id: "enable",
      title: "4. Enable another network",
      steps: [
        "Open the asset and find the Networks section. Press Enable on a network such as Ethereum Sepolia.",
        "Approve the transaction on Arc. Circle delivers the deployment to the other network, usually within a few minutes.",
        "Networks marked Experimental have not been fully tested yet. Arc Testnet and Ethereum Sepolia are verified.",
      ],
    },
    {
      id: "transfer",
      title: "5. Move tokens between networks",
      intro: "Tokens always move between Arc and another network. Two other networks cannot send to each other directly.",
      steps: [
        "Open the asset and press Transfer across chains. Choose the direction, the amount and the recipient.",
        "Your wallet is asked to switch to the source network, then to approve and burn the tokens there.",
        "Follow the stages: Initiated, Confirmed, Attestation, Delivery, Completed. Circle usually delivers the tokens for you.",
        "If delivery stalls, reopen the transfer and use the manual delivery option. Your wallet switches to the destination network and you pay a small gas fee there.",
        "Coming back from Ethereum Sepolia can take 15 to 20 minutes, because that network needs time to finalize.",
      ],
    },
    {
      id: "trouble",
      title: "6. If something goes wrong",
      steps: [
        "Wrong network warning: press Switch to Arc Testnet in the wallet panel. Arctis never signs on the wrong network.",
        "Your wallet declines the network switch: switch the network inside your wallet yourself, then try again.",
        "A launch fails before it starts: nothing was sent. Your inputs and logo are kept, so just press Launch asset again.",
        "A transfer or mint is pending: wait, then reopen it. Arctis checks the chain before doing anything again.",
        "Still stuck? The error message names the step that failed. Copy it when you report the problem on GitHub.",
      ],
    },
  ],
};

const hi: Guide = {
  title: "Arctis का इस्तेमाल कैसे करें",
  intro: "Arc Testnet पर टोकन बनाएँ, उसे मिंट करें, और दूसरे टेस्ट नेटवर्क पर भेजें। यहाँ सब कुछ बिना असली मूल्य वाले टेस्ट फंड से होता है।",
  testnetNote: "Arctis एक स्वतंत्र टेस्टनेट डेमो है, Circle का आधिकारिक उत्पाद नहीं। कभी असली फंड न भेजें।",
  sections: [
    {
      id: "wallet",
      title: "1. वॉलेट कनेक्ट करें",
      intro: "आपको एक वॉलेट ऐप या ब्राउज़र एक्सटेंशन चाहिए, और गैस के लिए Arc Testnet पर थोड़ा टेस्ट USDC।",
      steps: [
        "कंप्यूटर पर MetaMask, Rabby या Brave Wallet जैसा एक्सटेंशन इंस्टॉल करें, फिर उसी ब्राउज़र में Arctis खोलें। वह वॉलेट सूची में अपने आप दिखता है।",
        "Android या iOS पर या तो Arctis को अपने वॉलेट ऐप के ब्राउज़र (MetaMask, Trust Wallet, Coinbase Wallet, Brave) में खोलें, या वॉलेट कनेक्ट करें दबाकर अपना वॉलेट या WalletConnect चुनें। वॉलेट ऐप खुलकर मंज़ूरी माँगता है।",
        "वॉलेट कनेक्ट करें दबाएँ, अपना वॉलेट चुनें, फिर साइन इन दबाकर संदेश मंज़ूर करें। हस्ताक्षर मुफ़्त है और कोई लेनदेन नहीं भेजता।",
        "बैलेंस देखने, नेटवर्क बदलने, पता कॉपी करने या डिस्कनेक्ट करने के लिए ऊपर अपने पते से वॉलेट पैनल खोलें।",
        "टेस्ट फंड चाहिए? वॉलेट पैनल में टेस्ट फंड पाएँ बटन इस्तेमाल करें। Arc पर USDC ही गैस है और वही आपका बैलेंस भी।",
      ],
    },
    {
      id: "create",
      title: "2. टोकन बनाएँ",
      steps: [
        "एसेट बनाएँ दबाएँ। कम्युनिटी टोकन चुनें, या जारीकर्ता विवरण वाले डेमो के लिए डेमो रियल-वर्ल्ड एसेट।",
        "नाम, सिंबल, विवरण (काउंटर बताता है कि कितने अक्षर बचे हैं), डेसिमल और लोगो भरें। लोगो चुनते ही पढ़ लिया जाता है, इसलिए वॉलेट ऐप पर जाने के बाद भी सुरक्षित रहता है।",
        "शुरुआती सप्लाई चुनें। शून्य से शुरू करके बाद में मिंट करें, या लॉन्च के तुरंत बाद मिंट करने के लिए मात्रा चुनें। त्वरित मात्राएँ हैं 1,000, 100,000, 1,000,000, 10,000,000 और 1,000,000,000।",
        "समीक्षा दबाएँ। शुरुआती सप्लाई (हमेशा शून्य), शुरुआती मिंट, उसके बाद की सप्लाई, शुल्क और वॉलेट पुष्टियों की संख्या जाँचें।",
        "एसेट लॉन्च करें दबाएँ। आपके वॉलेट से पहले Arc Testnet पर जाने को कहा जाता है। स्विच मंज़ूर करें, फिर डिप्लॉयमेंट मंज़ूर करें।",
        "टोकन लाइव होने पर आपको उसका कॉन्ट्रैक्ट पता और एक्सप्लोरर लिंक दिखता है।",
      ],
    },
    {
      id: "mint",
      title: "3. टोकन मिंट करें",
      intro: "मिंटिंग नई सप्लाई बनाती है। केवल वही वॉलेट मिंट कर सकता है जिसने टोकन लॉन्च किया, और केवल Arc Testnet पर।",
      steps: [
        "अगर आपने शुरुआती मात्रा चुनी थी, तो डिप्लॉयमेंट के बाद मिंट चरण अपने आप खुलता है। उसकी समीक्षा करें और वॉलेट में पुष्टि करें। पुष्टि तक कुछ मिंट नहीं होता।",
        "वरना एसेट खोलकर मिंट टोकन दबाएँ। पाने वाला और मात्रा दर्ज करें, फिर समीक्षा करें।",
        "वॉलेट में पुष्टि करें। भेजे जाने पर आपको ट्रांज़ैक्शन हैश और एक्सप्लोरर लिंक दिखता है।",
        "अगर मिंट बीच में रुक जाए तो एसेट फिर खोलें। Arctis पहले चेन जाँचता है और एक ही मिंट दो बार नहीं भेजता।",
        "टोकन की कोई अधिकतम सप्लाई नहीं है। CCTP की ट्रांसफ़र रेट लिमिट केवल यह सीमित करती है कि नेटवर्कों के बीच एक ट्रांसफ़र कितना ले जा सकता है।",
      ],
    },
    {
      id: "enable",
      title: "4. दूसरा नेटवर्क चालू करें",
      steps: [
        "एसेट खोलकर नेटवर्क सेक्शन देखें। Ethereum Sepolia जैसे नेटवर्क पर चालू करें दबाएँ।",
        "Arc पर लेनदेन मंज़ूर करें। Circle डिप्लॉयमेंट को दूसरे नेटवर्क पर पहुँचाता है, आमतौर पर कुछ मिनटों में।",
        "प्रायोगिक चिह्नित नेटवर्क अभी पूरी तरह परखे नहीं गए हैं। Arc Testnet और Ethereum Sepolia सत्यापित हैं।",
      ],
    },
    {
      id: "transfer",
      title: "5. नेटवर्कों के बीच टोकन भेजें",
      intro: "टोकन हमेशा Arc और किसी दूसरे नेटवर्क के बीच चलते हैं। दो अन्य नेटवर्क सीधे एक-दूसरे को नहीं भेज सकते।",
      steps: [
        "एसेट खोलकर नेटवर्कों के पार ट्रांसफ़र दबाएँ। दिशा, मात्रा और पाने वाला चुनें।",
        "आपके वॉलेट से पहले स्रोत नेटवर्क पर जाने को कहा जाता है, फिर वहाँ टोकन बर्न करने की मंज़ूरी माँगी जाती है।",
        "चरण देखें: शुरू, पुष्ट, अटेस्टेशन, डिलीवरी, पूर्ण। आमतौर पर Circle आपके लिए टोकन पहुँचा देता है।",
        "डिलीवरी अटक जाए तो ट्रांसफ़र फिर खोलकर मैन्युअल डिलीवरी चुनें। आपका वॉलेट गंतव्य नेटवर्क पर जाता है और वहाँ थोड़ा गैस शुल्क लगता है।",
        "Ethereum Sepolia से वापसी में 15 से 20 मिनट लग सकते हैं, क्योंकि उस नेटवर्क को फ़ाइनल होने में समय लगता है।",
      ],
    },
    {
      id: "trouble",
      title: "6. कुछ गड़बड़ हो तो",
      steps: [
        "गलत नेटवर्क की चेतावनी: वॉलेट पैनल में Arc Testnet पर जाएँ दबाएँ। Arctis गलत नेटवर्क पर कभी हस्ताक्षर नहीं कराता।",
        "वॉलेट नेटवर्क बदलने से मना करे: नेटवर्क अपने वॉलेट के भीतर खुद बदलें, फिर दोबारा कोशिश करें।",
        "लॉन्च शुरू होने से पहले फेल हो: कुछ भेजा नहीं गया। आपकी जानकारी और लोगो सुरक्षित हैं, बस एसेट लॉन्च करें फिर दबाएँ।",
        "ट्रांसफ़र या मिंट लंबित हो: इंतज़ार करें, फिर उसे दोबारा खोलें। Arctis कुछ भी दोबारा करने से पहले चेन जाँचता है।",
        "फिर भी अटके हैं? त्रुटि संदेश उस चरण का नाम बताता है जो फेल हुआ। GitHub पर समस्या बताते समय उसे कॉपी करें।",
      ],
    },
  ],
};

export const GUIDES: Record<Locale, Guide> = { en, hi };
