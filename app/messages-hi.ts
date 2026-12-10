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

import type { MessageKey } from "./messages-en";

export const hi: Record<MessageKey, string> = {
  "nav.assets": "मेरे एसेट",
  "nav.activity": "गतिविधि",
  "nav.networks": "नेटवर्क",
  "language.switch": "भाषा बदलें",
  "theme.toggle": "लाइट और डार्क थीम बदलें",
  "wallet.connect": "वॉलेट कनेक्ट करें",
  "wallet.signIn": "साइन इन करें",
  "wallet.copy": "पता कॉपी करें",
  "wallet.copied": "कॉपी हो गया",
  "wallet.disconnect": "डिस्कनेक्ट करें",
  "wallet.chooseTitle": "वॉलेट कनेक्ट करें",
  "wallet.chooseBody": "एक वॉलेट चुनें, फिर यह साबित करने के लिए संदेश पर हस्ताक्षर करें कि वह आपका है। हस्ताक्षर मुफ़्त है और कोई लेनदेन नहीं भेजता।",
  "wallet.noneTitle": "कोई ब्राउज़र वॉलेट नहीं मिला",
  "wallet.noneBody": "Android पर इस पेज को MetaMask या Brave ब्राउज़र में खोलें, या कोई वॉलेट इंस्टॉल करके पेज रीलोड करें।",
  "wallet.openMetaMask": "MetaMask ऐप में खोलें",
  "wallet.checkWallet": "कनेक्ट करने और हस्ताक्षर करने के लिए अपना वॉलेट देखें।",
  "assets.title": "मेरे एसेट",
  "assets.description": "आपके लॉन्च किए गए एसेट और उनका सेटअप कहाँ तक पहुँचा।",
  "assets.create": "एसेट बनाएँ",
  "banner.title": "स्वतंत्र टेस्टनेट डेमो",
  "banner.body": "Arctis कोई आधिकारिक Circle उत्पाद नहीं है। यह केवल टेस्ट नेटवर्क पर चलता है। टोकन का कोई वास्तविक मूल्य नहीं है। असली धन कभी न भेजें।",
  "footer.powered": "Arc और Circle CCTP द्वारा संचालित",
  "footer.disclaimer": "एक स्वतंत्र टेस्टनेट प्रदर्शन, आधिकारिक Circle उत्पाद नहीं। Apache-2.0 नमूना circlefin/arc-asset-issuer पर आधारित।",
  "footer.source": "सोर्स कोड",
  "footer.profile": "GitHub प्रोफ़ाइल",
  "footer.upstream": "मूल नमूना",
  "networks.title": "नेटवर्क मानचित्र",
  "networks.description": "Arc केंद्र है। नई सप्लाई Arc पर जारी होती है, और CCTP उसे किसी भी सक्षम नेटवर्क तक और वापस ले जाता है।",
  "networks.hub": "केंद्र",
  "networks.domain": "CCTP डोमेन",
  "networks.gas": "गैस टोकन",
  "networks.faucet": "टेस्ट फंड पाएँ",
  "networks.explorer": "ब्लॉक एक्सप्लोरर",
  "networks.verified": "ऑनचेन सत्यापित",
  "networks.experimental": "प्रायोगिक: अभी परीक्षण नहीं हुआ",
  "networks.hint": "एक नेटवर्क चुनें",
  "fees.title": "अनुमानित लागत",
  "fees.body": "Arc पर लॉन्च करने में थोड़ी USDC गैस लगती है। दूसरा नेटवर्क सक्षम करने पर Circle का उद्धृत शुल्क भी USDC में लगता है, हाल के परीक्षणों में लगभग 0.4 USDC। पुष्टि से पहले सटीक कोट दिखाया जाता है।",
};
