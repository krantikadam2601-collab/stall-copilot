/* ==========================================================================
   FOOTFALL-SYNCED STALL COPILOT — Frontend Application
   Developer C — Vanilla JS (Zero build tools, fast & lightweight)
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     1. DEMO DATA CONSTANT (Works offline / with server stopped)
     ------------------------------------------------------------------------ */
  const DEMO_DATA = {
    catalog: {
      stall_type: 'Chai & Snacks Stall',
      language: 'mr',
      transcript:
        'माझ्या स्टॉलवर गरम मसाला चहा १५ रुपयांना, बन मस्का २५ रुपयांना, गरमागरम समोसा २० रुपयांना आणि वडापाव २० रुपयांना मिळतो. सोबत कांदा पोहे आणि कांदा भजी पण आहेत.',
      items: [
        { name: 'Masala Chai', price_inr: 15, category: 'Beverage', est_stock: 120 },
        { name: 'Bun Maska', price_inr: 25, category: 'Bakery', est_stock: 45 },
        { name: 'Samosa', price_inr: 20, category: 'Hot Snack', est_stock: 80 },
        { name: 'Vada Pav', price_inr: 20, category: 'Hot Snack', est_stock: 90 },
        { name: 'Kanda Poha', price_inr: 25, category: 'Breakfast', est_stock: 40 },
        { name: 'Kanda Bhaji', price_inr: 30, category: 'Evening Snack', est_stock: 35 }
      ]
    },
    plan: {
      stall_type: 'Chai & Snacks Stall',
      rush_source: 'timetable',
      slots: [
        {
          time: '07:30 - 10:30',
          label: 'Morning Office Rush',
          intensity: 'busy',
          stock: [
            { item: 'Masala Chai', qty: 55 },
            { item: 'Kanda Poha', qty: 35 },
            { item: 'Bun Maska', qty: 30 },
            { item: 'Vada Pav', qty: 25 }
          ],
          action: 'Metro trains arrive every 6 mins after 8:15 AM. Keep kettle hot and pack poha cups early.'
        },
        {
          time: '11:30 - 15:30',
          label: 'Midday Slow Window',
          intensity: 'slow',
          stock: [
            { item: 'Masala Chai', qty: 20 },
            { item: 'Samosa', qty: 15 },
            { item: 'Vada Pav', qty: 15 }
          ],
          action: 'Train frequency drops to 12 mins. Fry small batches and promote afternoon chai-samosa combo.'
        },
        {
          time: '17:00 - 20:30',
          label: 'Evening Return Peak',
          intensity: 'busy',
          stock: [
            { item: 'Masala Chai', qty: 45 },
            { item: 'Samosa', qty: 55 },
            { item: 'Vada Pav', qty: 55 },
            { item: 'Kanda Bhaji', qty: 35 }
          ],
          action: 'Heavy exit footfall from 5:30 PM. Keep fresh samosa and vada pav ready before every train exit.'
        },
        {
          time: '20:30 - 22:00',
          label: 'Late Closing Wind-down',
          intensity: 'slow',
          stock: [
            { item: 'Masala Chai', qty: 15 },
            { item: 'Bun Maska', qty: 10 },
            { item: 'Samosa', qty: 10 }
          ],
          action: 'Clear remaining snacks with a closing offer; stop new frying after 9:15 PM.'
        }
      ]
    },
    offers: {
      offers: [
        {
          slot: '07:30 - 10:30',
          item: 'Masala Chai + Bun Maska',
          text_mr: 'सकाळची घाई? गरमागरम मसाला चहा + बन मस्का फक्त ₹३५ मध्ये! मेट्रोच्या आधी झटपट नाश्ता.',
          text_hi: 'सुबह की जल्दी? गरमागरम मसाला चाय + बन मस्का सिर्फ ₹३५ में! मेट्रो से पहले झटपट नाश्ता।',
          board_line: 'CHAI + BUN MASKA ₹35'
        },
        {
          slot: '11:30 - 15:30',
          item: 'Samosa',
          text_mr: 'दुपारची खास ऑफर! २ कुरकुरीत समोसे घ्या आणि चहावर ₹५ सूट मिळवा.',
          text_hi: 'दोपहर का खास ऑफर! २ कुरकुरे समोसे लें और चाय पर ₹५ की छूट पाएं।',
          board_line: '2 SAMOSA + CHAI = SAVE ₹5'
        },
        {
          slot: '17:00 - 20:30',
          item: 'Vada Pav + Masala Chai',
          text_mr: 'संध्याकाळचा मेट्रो स्पेशल! गरम वडापाव आणि मसाला चहा फक्त ₹३० मध्ये.',
          text_hi: 'शाम का मेट्रो स्पेशल! गरम वडा पाव और मसाला चाय सिर्फ ₹३० में।',
          board_line: 'EVENING RUSH: VADA PAV + CHAI ₹30'
        }
      ]
    },
    evening_update: {
      transcript:
        'आज संध्याकाळी ५:३० ते ७:३० दरम्यान खूप गर्दी होती. वडापाव आणि समोसा पूर्ण संपले, पण १० बन मस्का आणि थोडे पोहे शिल्लक राहिले.',
      sold_out: ['Vada Pav', 'Samosa'],
      leftover: ['Bun Maska (10)', 'Kanda Poha (8)'],
      vendor_busy_window: '17:30 - 19:30',
      plan_changes: [
        { item: 'Vada Pav', change: '+20 qty for Evening Return Peak' },
        { item: 'Samosa', change: '+15 qty for Evening Return Peak' },
        { item: 'Bun Maska', change: '-10 qty for Morning/Closing' }
      ]
    },
    activity_log: [
      { id: 1, text: 'Detected 6 products.', time: '07:10 AM' },
      { id: 2, text: 'Created a stock plan for 4 time slots.', time: '07:12 AM' },
      { id: 3, text: 'Generated 3 promotional offers.', time: '07:14 AM' },
      { id: 4, text: 'Updated tomorrow plan from evening voice feedback.', time: '09:40 PM' }
    ]
  };

  /* ------------------------------------------------------------------------
     2. MULTILINGUAL STRINGS (Marathi / Hindi / English)
     ------------------------------------------------------------------------ */
  const I18N = {
    mr: {
      appName: 'स्टॉल कोपायलट',
      appTagline: 'मेट्रो गर्दीनुसार स्टॉल मदत',
      demoBadge: 'डेमो डेटा',
      demoModeBtn: 'डेमो मोड',
      navDashboard: 'आज',
      navSetup: 'सेटअप',
      navPlan: 'प्लॅन',
      navOffers: 'ऑफर्स',
      navEvening: 'संध्याकाळ',
      navHow: 'कसे चालते',
      navLog: 'AI नोंदी',
      dashWelcomeTitle: 'नमस्कार! आजचा स्टॉल प्लॅन तयार करूया',
      dashWelcomeSub: 'मेट्रोच्या गर्दीनुसार तुमचा चहा-नाश्त्याचा साठा आणि ऑफर्स नियोजित करा.',
      dashStallInfo: 'स्टॉल माहिती',
      dashStallTypeLabel: 'स्टॉल प्रकार',
      dashStationLabel: 'जवळचे मेट्रो स्टेशन',
      dashItemsCountLabel: 'नोंदवलेल्या वस्तू',
      dashTodayStatus: 'आजची स्थिती',
      dashStepCatalog: 'वस्तू यादी',
      dashStepPlan: 'स्टॉक प्लॅन',
      dashStepOffers: 'ऑफर्स',
      dashStepEvening: 'संध्याकाळ अपडेट',
      dashStatusDone: 'तयार',
      dashStatusPending: 'बाकी',
      dashQuickActions: 'मुख्य कामे',
      dashActionSetupSub: 'फोटो व आवाज जोडा',
      dashActionPlanSub: 'वेळेनुसार स्टॉक पहा',
      dashActionOffersSub: 'मराठी/हिंदी ऑफर कॉपी करा',
      dashActionEveningSub: 'आजची विक्री सांगा',
      logTitle: 'AI कार्य नोंदी (Activity Log)',
      logSubtitle: 'तुमच्या स्टॉल कोपायलटने केलेली सर्व कामे येथे दिसतात.',
      logEmpty: 'अद्याप कोणतीही AI नोंद नाही. सेटअप सुरू करा किंवा डेमो मोड दाबा.',
      logClearBtn: 'नोंदी साफ करा',
      howTitle: 'स्टॉल कोपायलट कसे काम करते',
      howSubtitle: '५ सोप्या पायऱ्या आणि तुमच्या स्टॉलची थेट AI कार्य नोंद.',
      howStep1Title: '१. फोटो',
      howStep1Desc: 'तुमच्या स्टॉलचा किंवा मेनूचा फोटो अपलोड करा.',
      howStep2Title: '२. आवाज',
      howStep2Desc: 'मराठी किंवा हिंदीत वस्तू आणि दर बोला.',
      howStep3Title: '३. प्लॅन',
      howStep3Desc: 'मेट्रोच्या गर्दीनुसार ४ वेळेचा स्टॉक प्लॅन मिळवा.',
      howStep4Title: '४. ऑफर्स',
      howStep4Desc: 'मराठी आणि हिंदी ऑफर कॉपी करून बोर्डवर लिहा.',
      howStep5Title: '५. शिकणारे चक्र',
      howStep5Desc: 'संध्याकाळच्या विक्रीनुसार उद्याचा प्लॅन आपोआप सुधारतो.',
      howLiveLogTitle: 'थेट AI कार्य नोंद (Live Activity Log)',
      howBtnTryDemo: 'डेमो चालवा',
      defaultStation: 'पुणे मेट्रो स्टेशन (नमुना)',
      defaultStallType: 'चहा आणि नाश्ता स्टॉल',
      heroKicker: 'लहान स्टॉल, मोठी स्वप्ने',
      heroTitle: 'मेट्रोच्या प्रत्येक ट्रेननुसार तुमचा स्टॉल चालवा',
      heroLead: 'फोटो काढा, मराठी किंवा हिंदीत बोला आणि काही सेकंदात स्टॉक प्लॅन व ऑफर्स मिळवा.',
      heroBtnStart: 'मी विक्रेता आहे',
      heroBtnDemo: 'डेमो पहा',
      heroBtnDash: 'डॅशबोर्ड उघडा',
      loginBadge: 'डेमो लॉगिन',
      loginTitle: 'तुमच्या स्टॉलमध्ये स्वागत आहे',
      loginSub: 'नाव आणि मोबाईल नंबर टाका (डेमो लॉगिन) किंवा पाहुणे म्हणून पुढे जा.',
      loginNameLabel: 'तुमचे नाव',
      loginNamePlaceholder: 'उदा. रमेश काका',
      loginPhoneLabel: 'मोबाईल नंबर',
      loginPhonePlaceholder: 'उदा. 9876543210',
      btnDemoLogin: 'डेमो लॉगिन',
      btnGuestLogin: 'पाहुणे म्हणून सुरू ठेवा',
      onboardTitle: '३ सोप्या पायऱ्यांत सेटअप',
      onboardStep1: '१. भाषा',
      onboardStep2: '२. स्टॉल प्रकार',
      onboardStep3: '३. मेट्रो स्टेशन',
      onboardLangPrompt: 'तुमची आवडती भाषा निवडा:',
      onboardStallPrompt: 'तुमचा स्टॉल कशाचा आहे?',
      onboardStallCustom: 'किंवा वेगळा प्रकार लिहा',
      onboardStationPrompt: 'जवळचे मेट्रो स्टेशन कोणते?',
      onboardStationCustom: 'किंवा स्टेशनचे नाव लिहा',
      btnNextStep: 'पुढे जा',
      btnPrevStep: 'मागे',
      btnFinishOnboard: 'पूर्ण झाले',
      btnEditProfile: 'स्टॉल सेटिंग बदला',
      btnRevisitOnboard: 'स्टॉल माहिती बदला',
      guestVendorName: 'पाहुणे विक्रेता',
      loadingDefault: 'तुमचा स्टॉल प्लॅन तयार होत आहे...',
      loadingDemo: 'डेमो डेटा लोड होत आहे...',
      loadingCatalog: 'फोटो आणि आवाज तपासत आहे...',
      loadingPlan: 'मेट्रो वेळापत्रकानुसार प्लॅन बनवत आहे...',
      loadingOffers: 'मराठी आणि हिंदी ऑफर्स तयार होत आहेत...',
      loadingEvening: 'तुमच्या अनुभवानुसार उद्याचा प्लॅन सुधारत आहे...',

      setupTitle: 'स्टॉल आणि वस्तू सेटअप',
      setupSubtitle: 'स्टॉलचा फोटो अपलोड करा आणि मराठी किंवा हिंदीत बोला.',
      photoHeading: '१. स्टॉलचा फोटो निवडा',
      photoEmpty: 'फोटो अद्याप निवडलेला नाही. कॅमेरा वापरा किंवा नमुना फोटो निवडा.',
      btnUploadPhoto: 'फोटो निवडा',
      btnTakePhoto: 'कॅमेरा',
      btnSamplePhoto: 'नमुना फोटो',
      voiceHeading: '२. स्टॉलची माहिती बोला',
      btnStartMic: 'बोलणे सुरू करा',
      btnStopMic: 'थांबवा',
      transcriptLabel: 'तुमचा आवाज / मजकूर (दुरुस्त करू शकता)',
      transcriptPlaceholder: 'उदा. माझ्याकडे चहा ₹१५, वडापाव ₹२०, समोसा ₹२० ला आहे...',
      btnDetectCatalog: 'वस्तू ओळखा',
      catalogueHeading: '३. ओळखलेल्या वस्तू',
      estimateNote: 'अंदाज आहे. बदलण्यासाठी टॅप करा.',
      btnAddItem: 'नवीन वस्तू जोडा',
      newItemName: 'वस्तूचे नाव',
      newItemPrice: 'किंमत (₹)',
      newItemStock: 'साठा',
      btnBuildPlan: 'वेळेनुसार प्लॅन बनवा',
      emptyCatalog: 'अद्याप वस्तू नाहीत. वरून फोटो/आवाज तपासा किंवा डेमो मोड दाबा.',

      planTitle: 'वेळेनुसार स्टॉक प्लॅन',
      planSubtitle: 'मेट्रोच्या गर्दीनुसार प्रत्येक वेळेसाठी तयार केलेला अंदाज.',
      rushSourceLabel: 'गर्दीचा आधार',
      rushTimetable: 'मेट्रो वेळापत्रक',
      rushProfile: 'स्टॉल प्रोफाइल',
      rushVendor: 'तुमची दिलेली वेळ',
      busyTag: 'जास्त गर्दी',
      slowTag: 'कमी गर्दी',
      vendorWindowLabel: 'तुमची खास गर्दीची वेळ (ऐच्छिक)',
      vendorWindowPlaceholder: 'उदा. 17:30 - 19:30',
      btnRefreshPlan: 'प्लॅन अपडेट करा',
      btnGoOffers: 'ऑफर्स बनवा',
      emptyPlan: 'प्लॅन तयार नाही. आधी वस्तू निवडा किंवा डेमो मोड वापरा.',

      offersTitle: 'प्रमोशनल ऑफर्स',
      offersSubtitle: 'ग्राहकांना आकर्षित करण्यासाठी बोर्डवर लिहा किंवा शेअर करा.',
      btnRegenerateOffers: 'नवीन ऑफर्स बनवा',
      boardPreview: 'फळ्यावर लिहिण्यासाठी',
      labelMarathi: 'मराठी संदेश',
      labelHindi: 'हिंदी संदेश',
      btnCopyMr: 'मराठी कॉपी करा',
      btnCopyHi: 'हिंदी कॉपी करा',
      btnCopyBoard: 'बोर्ड ओळ कॉपी करा',
      copiedToast: 'कॉपी झाले!',
      emptyOffers: 'ऑफर्स तयार नाहीत. आधी प्लॅन बनवा किंवा डेमो मोड दाबा.',

      eveningTitle: 'दिवसअखेर अपडेट (संध्याकाळ)',
      eveningSubtitle: 'आज काय संपले आणि काय शिल्लक राहिले ते सांगा. उद्याचा प्लॅन आपोआप सुधारेल.',
      eveningRecordHeading: 'आवाजात किंवा लिहून सांगा',
      eveningPlaceholder: 'उदा. आज ५:३० ते ७:३० खूप गर्दी होती. वडापाव संपला, पण १० बन मस्का शिल्लक राहिले.',
      btnUpdatePlan: 'प्लॅन अपडेट करा',
      soldOutHeading: 'पूर्ण विकले गेले',
      leftoverHeading: 'शिल्लक राहिले',
      busyWindowHeading: 'नोंदवलेली गर्दीची वेळ',
      changesHeading: 'उद्याच्या प्लॅनमध्ये बदल',
      noneLabel: 'काही नाही',
      micNotSupported: 'या ब्राउझरमध्ये माइक उपलब्ध नाही — खाली लिहा किंवा डेमो वापरा.',
      micPermissionDenied: 'माइकची परवानगी नाकारली गेली. कृपया परवानगी द्या किंवा खाली मजकूर लिहा.',
      cameraPermissionDenied: 'फोटो किंवा कॅमेरा उघडता आला नाही. कृपया नमुना फोटो वापरा किंवा पुन्हा प्रयत्न करा.',
      stallOptChai: 'चहा आणि नाश्ता स्टॉल',
      stallOptVada: 'वडापाव आणि समोसा गाडी',
      stallOptPoha: 'नाश्ता आणि पोहे कॉर्नर',
      stallOptJuice: 'फळे आणि ज्यूस स्टॉल',
      stationCivilCourt: 'सिव्हिल कोर्ट मेट्रो',
      stationSwargate: 'स्वारगेट मेट्रो',
      stationDadar: 'दादर मेट्रो',
      stationAndheri: 'अंधेरी मेट्रो',
      stationVanaz: 'वनाज मेट्रो',
      logDetectedPrefix: 'ओळखलेल्या वस्तू:',
      logPlanPrefix: 'स्टॉक प्लॅन तयार (वेळ स्लॉट):',
      logOffersPrefix: 'तयार केलेल्या ऑफर्स:',
      logEveningDone: 'संध्याकाळच्या माहितीवरून उद्याचा प्लॅन अपडेट झाला.',
      logProfileDone: 'स्टॉल प्रोफाइल सेव्ह झाले.',
      demoLoadedToast: 'डेमो डेटा तयार आहे!',
      catalogReadyToast: 'वस्तू यादी तयार झाली!',
      planReadyToast: 'स्टॉक प्लॅन तयार झाला!',
      offersReadyToast: 'ऑफर्स तयार झाल्या!',
      eveningUpdatedToast: 'संध्याकाळच्या माहितीप्रमाणे प्लॅन अपडेट झाला!',
      serverErrorFriendly: 'सर्व्हरशी संपर्क होऊ शकला नाही. डेमो डेटा दाखवत आहे.',
      btnUseDemoData: 'डेमो डेटा वापरा'
    },
    hi: {
      appName: 'स्टॉल कोपायलट',
      appTagline: 'मेट्रो भीड़ अनुसार स्टॉल मदद',
      demoBadge: 'डेमो डेटा',
      demoModeBtn: 'डेमो मोड',
      navDashboard: 'आज',
      navSetup: 'सेटअप',
      navPlan: 'प्लान',
      navOffers: 'ऑफ़र',
      navEvening: 'शाम',
      navHow: 'कैसे काम',
      navLog: 'AI लॉग',
      dashWelcomeTitle: 'नमस्ते! आज का स्टॉल प्लान तैयार करें',
      dashWelcomeSub: 'मेट्रो की भीड़ के हिसाब से अपना स्टॉक और ऑफ़र तय करें।',
      dashStallInfo: 'स्टॉल की जानकारी',
      dashStallTypeLabel: 'स्टॉल का प्रकार',
      dashStationLabel: 'नज़दीकी मेट्रो स्टेशन',
      dashItemsCountLabel: 'कुल सामान',
      dashTodayStatus: 'आज की योजना स्थिति',
      dashStepCatalog: 'सामान सूची',
      dashStepPlan: 'स्टॉक प्लान',
      dashStepOffers: 'ऑफ़र',
      dashStepEvening: 'शाम अपडेट',
      dashStatusDone: 'तैयार',
      dashStatusPending: 'बाकी',
      dashQuickActions: 'मुख्य काम',
      dashActionSetupSub: 'फ़ोटो और आवाज़ जोड़ें',
      dashActionPlanSub: 'समय अनुसार स्टॉक देखें',
      dashActionOffersSub: 'मराठी/हिंदी ऑफ़र कॉपी करें',
      dashActionEveningSub: 'आज की बिक्री बताएं',
      logTitle: 'AI कार्य लॉग (Activity Log)',
      logSubtitle: 'आपके स्टॉल कोपायलट द्वारा किए गए सभी काम यहाँ दिखते हैं।',
      logEmpty: 'अभी कोई AI गतिविधि नहीं है। सेटअप शुरू करें या डेमो मोड दबाएं।',
      logClearBtn: 'लॉग साफ़ करें',
      howTitle: 'स्टॉल कोपायलट कैसे काम करता है',
      howSubtitle: '५ आसान कदम और आपके स्टॉल का लाइव AI कार्य लॉग।',
      howStep1Title: '१. फ़ोटो',
      howStep1Desc: 'अपने स्टॉल या सामान की एक साफ़ फ़ोटो लें।',
      howStep2Title: '२. आवाज़',
      howStep2Desc: 'हिंदी या मराठी में अपना मेनू और दाम बोलें।',
      howStep3Title: '३. प्लान',
      howStep3Desc: 'मेट्रो टाइमटेबल के साथ ४ स्लॉट का स्टॉक प्लान पाएं।',
      howStep4Title: '४. ऑफ़र',
      howStep4Desc: 'मराठी व हिंदी ऑफ़र कॉपी करें और बोर्ड पर लिखें।',
      howStep5Title: '५. सीखने का चक्र',
      howStep5Desc: 'शाम के फीडबैक से कल का स्टॉक अपने आप सुधरता है।',
      howLiveLogTitle: 'लाइव AI कार्य लॉग (Live Activity Log)',
      howBtnTryDemo: 'डेमो चलाएं',
      defaultStation: 'नज़दीकी मेट्रो स्टेशन',
      defaultStallType: 'चाय और नाश्ता स्टॉल',
      heroKicker: 'छोटे स्टॉल, बड़ी कहानियाँ',
      heroTitle: 'मेट्रो की हर ट्रेन के साथ अपने स्टॉल को स्मार्ट बनाएं',
      heroLead: 'स्टॉल की फ़ोटो लें, हिंदी या मराठी में बोलें और तुरंत स्टॉक प्लान व ऑफ़र पाएं।',
      heroBtnStart: 'मैं विक्रेता हूँ',
      heroBtnDemo: 'डेमो देखें',
      heroBtnDash: 'डैशबोर्ड खोलें',
      loginBadge: 'डेमो लॉगिन',
      loginTitle: 'आपके स्टॉल में स्वागत है',
      loginSub: 'नाम और फ़ोन नंबर डालें (डेमो लॉगिन) या मेहमान के रूप में आगे बढ़ें।',
      loginNameLabel: 'आपका नाम',
      loginNamePlaceholder: 'जैसे: रमेश भाई',
      loginPhoneLabel: 'फ़ोन नंबर',
      loginPhonePlaceholder: 'जैसे: 9876543210',
      btnDemoLogin: 'डेमो लॉगिन',
      btnGuestLogin: 'मेहमान के रूप में जारी रखें',
      onboardTitle: '३ आसान चरणों में सेटअप',
      onboardStep1: '१. भाषा',
      onboardStep2: '२. स्टॉल प्रकार',
      onboardStep3: '३. मेट्रो स्टेशन',
      onboardLangPrompt: 'अपनी भाषा चुनें:',
      onboardStallPrompt: 'आपका स्टॉल किस चीज़ का है?',
      onboardStallCustom: 'या अलग प्रकार लिखें',
      onboardStationPrompt: 'नज़दीकी मेट्रो स्टेशन कौन सा है?',
      onboardStationCustom: 'या स्टेशन का नाम लिखें',
      btnNextStep: 'आगे बढ़ें',
      btnPrevStep: 'पीछे',
      btnFinishOnboard: 'पूरा करें',
      btnEditProfile: 'स्टॉल सेटिंग बदलें',
      btnRevisitOnboard: 'स्टॉल जानकारी बदलें',
      guestVendorName: 'मेहमान विक्रेता',
      loadingDefault: 'आपका स्टॉल प्लान तैयार हो रहा है...',
      loadingDemo: 'डेमो डेटा लोड हो रहा है...',
      loadingCatalog: 'फ़ोटो और आवाज़ की जाँच हो रही है...',
      loadingPlan: 'मेट्रो टाइमटेबल से प्लान बन रहा है...',
      loadingOffers: 'मराठी और हिंदी ऑफ़र तैयार हो रहे हैं...',
      loadingEvening: 'आपके अनुभव से कल का प्लान अपडेट हो रहा है...',

      setupTitle: 'स्टॉल और सामान सेटअप',
      setupSubtitle: 'स्टॉल की फ़ोटो चुनें और हिंदी या मराठी में बोलें।',
      photoHeading: '१. स्टॉल की फ़ोटो चुनें',
      photoEmpty: 'अभी कोई फ़ोटो नहीं चुनी गई। कैमरा या सैंपल फ़ोटो चुनें।',
      btnUploadPhoto: 'फ़ोटो चुनें',
      btnTakePhoto: 'कैमरा',
      btnSamplePhoto: 'सैंपल फ़ोटो',
      voiceHeading: '२. सामान की जानकारी बोलें',
      btnStartMic: 'बोलना शुरू करें',
      btnStopMic: 'रोकें',
      transcriptLabel: 'आपकी आवाज़ / टेक्स्ट (बदल सकते हैं)',
      transcriptPlaceholder: 'जैसे: मेरे पास मसाला चाय ₹15, समोसा ₹20, वड़ा पाव ₹20 है...',
      btnDetectCatalog: 'सामान पहचानें',
      catalogueHeading: '३. पहचाना गया सामान',
      estimateNote: 'अनुमान है। बदलने के लिए टैप करें।',
      btnAddItem: 'नया सामान जोड़ें',
      newItemName: 'सामान का नाम',
      newItemPrice: 'कीमत (₹)',
      newItemStock: 'स्टॉक',
      btnBuildPlan: 'टाइम प्लान बनाएं',
      emptyCatalog: 'अभी कोई सामान नहीं है। ऊपर से पहचानें या डेमो मोड दबाएं।',

      planTitle: 'समय के अनुसार स्टॉक प्लान',
      planSubtitle: 'मेट्रो भीड़ के हिसाब से हर स्लॉट का अनुमानित स्टॉक।',
      rushSourceLabel: 'भीड़ का आधार',
      rushTimetable: 'मेट्रो टाइमटेबल',
      rushProfile: 'स्टॉल प्रोफ़ाइल',
      rushVendor: 'आपका बताया समय',
      busyTag: 'ज़्यादा भीड़',
      slowTag: 'कम भीड़',
      vendorWindowLabel: 'आपका व्यस्त समय (वैकल्पिक)',
      vendorWindowPlaceholder: 'जैसे: 17:30 - 19:30',
      btnRefreshPlan: 'प्लान अपडेट करें',
      btnGoOffers: 'ऑफ़र बनाएं',
      emptyPlan: 'प्लान तैयार नहीं है। पहले सामान चुनें या डेमो मोड चलाएं।',

      offersTitle: 'प्रमोशनल ऑफ़र',
      offersSubtitle: 'ग्राहकों को आकर्षित करने के लिए बोर्ड पर लिखें या शेयर करें।',
      btnRegenerateOffers: 'नए ऑफ़र बनाएं',
      boardPreview: 'बोर्ड पर लिखने के लिए',
      labelMarathi: 'मराठी संदेश',
      labelHindi: 'हिंदी संदेश',
      btnCopyMr: 'मराठी कॉपी करें',
      btnCopyHi: 'हिंदी कॉपी करें',
      btnCopyBoard: 'बोर्ड लाइन कॉपी करें',
      copiedToast: 'कॉपी हो गया!',
      emptyOffers: 'ऑफ़र तैयार नहीं हैं। पहले प्लान बनाएं या डेमो मोड दबाएं।',

      eveningTitle: 'दिन के अंत का अपडेट (शाम)',
      eveningSubtitle: 'आज क्या खत्म हुआ और क्या बचा बताएं। कल का प्लान अपने आप सुधर जाएगा।',
      eveningRecordHeading: 'आवाज़ से या लिखकर बताएं',
      eveningPlaceholder: 'जैसे: आज 5:30 से 7:30 बहुत भीड़ थी। वड़ा पाव खत्म हो गया, 10 बन मस्का बच गए।',
      btnUpdatePlan: 'प्लान अपडेट करें',
      soldOutHeading: 'पूरी तरह बिका',
      leftoverHeading: 'बचा हुआ सामान',
      busyWindowHeading: 'व्यस्त समय',
      changesHeading: 'कल के प्लान में बदलाव',
      noneLabel: 'कुछ नहीं',
      micNotSupported: 'इस ब्राउज़र में माइक उपलब्ध नहीं है — नीचे लिखें या डेमो चलाएं।',
      micPermissionDenied: 'माइक की अनुमति नहीं मिली। कृपया अनुमति दें या नीचे टाइप करें।',
      cameraPermissionDenied: 'फ़ोटो या कैमरा नहीं खुल सका। कृपया सैंपल फ़ोटो चुनें या फिर प्रयास करें।',
      stallOptChai: 'चाय और नाश्ता स्टॉल',
      stallOptVada: 'वड़ा पाव और समोसा ठेला',
      stallOptPoha: 'नाश्ता और पोहा कॉर्नर',
      stallOptJuice: 'फल और जूस स्टॉल',
      stationCivilCourt: 'सिविल कोर्ट मेट्रो',
      stationSwargate: 'स्वारगेट मेट्रो',
      stationDadar: 'दादर मेट्रो',
      stationAndheri: 'अंधेरी मेट्रो',
      stationVanaz: 'वनाज़ मेट्रो',
      logDetectedPrefix: 'पहचाने गए उत्पाद:',
      logPlanPrefix: 'स्टॉक प्लान तैयार (स्लॉट):',
      logOffersPrefix: 'तैयार किए गए ऑफ़र:',
      logEveningDone: 'शाम के फीडबैक से कल का प्लान अपडेट हुआ।',
      logProfileDone: 'स्टॉल प्रोफ़ाइल सेव हो गई।',
      demoLoadedToast: 'डेमो डेटा तैयार है!',
      catalogReadyToast: 'सामान सूची तैयार हो गई!',
      planReadyToast: 'स्टॉक प्लान तैयार हो गया!',
      offersReadyToast: 'ऑफ़र तैयार हो गए!',
      eveningUpdatedToast: 'शाम के अपडेट से प्लान सुधर गया!',
      serverErrorFriendly: 'सर्वर से संपर्क नहीं हो पाया। डेमो डेटा दिखा रहे हैं।',
      btnUseDemoData: 'डेमो डेटा उपयोग करें'
    },
    en: {
      appName: 'Stall Copilot',
      appTagline: 'Metro Footfall AI Helper',
      demoBadge: 'Demo data',
      demoModeBtn: 'Demo mode',
      navDashboard: 'Today',
      navSetup: 'Setup',
      navPlan: 'Plan',
      navOffers: 'Offers',
      navEvening: 'Evening',
      navHow: 'How',
      navLog: 'AI Log',
      dashWelcomeTitle: 'Welcome! Ready to plan your stall day',
      dashWelcomeSub: 'Keep stock and offers synced with nearby metro footfall.',
      dashStallInfo: 'Stall Information',
      dashStallTypeLabel: 'Stall Type',
      dashStationLabel: 'Nearest Metro Station',
      dashItemsCountLabel: 'Products Ready',
      dashTodayStatus: "Today's Planning Status",
      dashStepCatalog: 'Catalogue',
      dashStepPlan: 'Stock Plan',
      dashStepOffers: 'Offers',
      dashStepEvening: 'Evening Update',
      dashStatusDone: 'Ready',
      dashStatusPending: 'Pending',
      dashQuickActions: 'Main Actions',
      dashActionSetupSub: 'Upload photo & speak menu',
      dashActionPlanSub: 'Check busy & slow windows',
      dashActionOffersSub: 'Copy Marathi/Hindi promos',
      dashActionEveningSub: 'Record day-end feedback',
      logTitle: 'Agent Activity Log',
      logSubtitle: 'Everything your AI copilot has done for your stall today.',
      logEmpty: 'No AI actions recorded yet. Start in Setup or tap Demo mode.',
      logClearBtn: 'Clear Log',
      howTitle: 'How Stall Copilot Works',
      howSubtitle: '5 simple steps synced with metro rush, plus your live AI activity log.',
      howStep1Title: '1. Photo',
      howStep1Desc: 'Snap or upload a photo of your stall counter.',
      howStep2Title: '2. Voice',
      howStep2Desc: 'Speak your items and prices in Marathi or Hindi.',
      howStep3Title: '3. Plan',
      howStep3Desc: 'Get a 4-slot stock plan tuned to metro train rush.',
      howStep4Title: '4. Offers',
      howStep4Desc: 'Copy Marathi & Hindi promo lines for your chalkboard.',
      howStep5Title: '5. Learning Loop',
      howStep5Desc: 'Day-end voice feedback tunes tomorrow’s stock automatically.',
      howLiveLogTitle: 'Live Activity Log',
      howBtnTryDemo: 'Run Demo',
      defaultStation: 'Metro Gate Stall',
      defaultStallType: 'Chai & Snacks Stall',
      heroKicker: 'Small Stalls, Big Stories',
      heroTitle: 'Sync your street stall with every metro rush',
      heroLead: 'Snap your stall, speak in Marathi or Hindi, and get a time-based stock plan & offers in seconds.',
      heroBtnStart: "I'm a vendor",
      heroBtnDemo: 'Try Demo Mode',
      heroBtnDash: 'Open Dashboard',
      loginBadge: 'Demo login',
      loginTitle: 'Welcome to your Stall Copilot',
      loginSub: 'Sign in with a demo login (saved locally) or continue as a guest.',
      loginNameLabel: 'Your Name',
      loginNamePlaceholder: 'e.g. Ramesh Kaka',
      loginPhoneLabel: 'Phone Number',
      loginPhonePlaceholder: 'e.g. 9876543210',
      btnDemoLogin: 'Demo login',
      btnGuestLogin: 'Continue as guest',
      onboardTitle: 'Quick 3-Step Setup',
      onboardStep1: '1. Language',
      onboardStep2: '2. Stall Type',
      onboardStep3: '3. Metro Station',
      onboardLangPrompt: 'Choose your preferred language:',
      onboardStallPrompt: 'What kind of stall do you run?',
      onboardStallCustom: 'Or type your stall type',
      onboardStationPrompt: 'Which metro station is nearest?',
      onboardStationCustom: 'Or type station name',
      btnNextStep: 'Next',
      btnPrevStep: 'Back',
      btnFinishOnboard: 'Finish Setup',
      btnEditProfile: 'Profile / Login',
      btnRevisitOnboard: 'Change Stall Info',
      guestVendorName: 'Guest Vendor',
      loadingDefault: 'Preparing your stall plan...',
      loadingDemo: 'Loading demo stall data...',
      loadingCatalog: 'Reading stall photo and voice note...',
      loadingPlan: 'Syncing with metro rush timetable...',
      loadingOffers: 'Writing Marathi & Hindi offers...',
      loadingEvening: 'Adjusting tomorrow plan from feedback...',

      setupTitle: 'Stall & Product Setup',
      setupSubtitle: 'Upload a stall photo and speak in Marathi or Hindi.',
      photoHeading: '1. Stall Photo',
      photoEmpty: 'No photo selected yet. Take a photo or try the sample stall photo.',
      btnUploadPhoto: 'Choose Photo',
      btnTakePhoto: 'Camera',
      btnSamplePhoto: 'Sample Photo',
      voiceHeading: '2. Speak Your Menu',
      btnStartMic: 'Start Voice',
      btnStopMic: 'Stop Voice',
      transcriptLabel: 'Voice Transcript (tap to edit)',
      transcriptPlaceholder: 'e.g. Masala chai 15 rupees, vada pav 20 rupees, samosa 20 rupees...',
      btnDetectCatalog: 'Detect Products',
      catalogueHeading: '3. Detected Products',
      estimateNote: 'Estimate. Tap to correct.',
      btnAddItem: 'Add Product',
      newItemName: 'Product name',
      newItemPrice: 'Price (₹)',
      newItemStock: 'Est. stock',
      btnBuildPlan: 'Generate Demand Plan',
      emptyCatalog: 'No products yet. Upload a photo, speak, or tap Demo mode.',

      planTitle: 'Time-Based Stock Plan',
      planSubtitle: 'Recommended stock synced with metro train arrivals.',
      rushSourceLabel: 'Rush source',
      rushTimetable: 'Metro timetable',
      rushProfile: 'Stall profile',
      rushVendor: 'Vendor busy window',
      busyTag: 'Busy Rush',
      slowTag: 'Slow Window',
      vendorWindowLabel: 'Your extra busy window (optional)',
      vendorWindowPlaceholder: 'e.g. 17:30 - 19:30',
      btnRefreshPlan: 'Refresh Plan',
      btnGoOffers: 'Generate Offers',
      emptyPlan: 'No plan yet. Detect products first or tap Demo mode.',

      offersTitle: 'Promotional Offers',
      offersSubtitle: 'Chalkboard lines and shareable Marathi/Hindi messages.',
      btnRegenerateOffers: 'Regenerate Offers',
      boardPreview: 'Chalkboard Line',
      labelMarathi: 'Marathi Message',
      labelHindi: 'Hindi Message',
      btnCopyMr: 'Copy Marathi',
      btnCopyHi: 'Copy Hindi',
      btnCopyBoard: 'Copy Board Line',
      copiedToast: 'Copied!',
      emptyOffers: 'No offers yet. Build a stock plan first or tap Demo mode.',

      eveningTitle: 'Day-End Update (Evening)',
      eveningSubtitle: 'Share what sold out and what was left over to tune tomorrow.',
      eveningRecordHeading: 'Record or Type Day-End Feedback',
      eveningPlaceholder: 'e.g. Very busy 5:30 to 7:30 PM. Vada pav & samosa sold out, 10 bun maska left.',
      btnUpdatePlan: 'Update Plan',
      soldOutHeading: 'Sold Out',
      leftoverHeading: 'Leftover',
      busyWindowHeading: 'Recorded Busy Window',
      changesHeading: 'Plan Adjustments',
      noneLabel: 'None',
      micNotSupported: 'Microphone is unavailable here — type below or use Demo mode.',
      micPermissionDenied: 'Microphone permission was denied. Allow mic access or type below.',
      cameraPermissionDenied: 'Could not open photo or camera. Try Sample Photo or pick another image.',
      stallOptChai: 'Chai & Snacks Stall',
      stallOptVada: 'Vada Pav & Samosa Cart',
      stallOptPoha: 'Breakfast & Poha Corner',
      stallOptJuice: 'Fruit & Juice Stall',
      stationCivilCourt: 'Civil Court Metro',
      stationSwargate: 'Swargate Metro',
      stationDadar: 'Dadar Metro',
      stationAndheri: 'Andheri Metro',
      stationVanaz: 'Vanaz Metro',
      logDetectedPrefix: 'Detected products:',
      logPlanPrefix: 'Created stock plan slots:',
      logOffersPrefix: 'Generated promotional offers:',
      logEveningDone: 'Updated tomorrow plan from evening feedback.',
      logProfileDone: 'Saved stall profile.',
      demoLoadedToast: 'Demo data loaded!',
      catalogReadyToast: 'Product catalogue ready!',
      planReadyToast: 'Demand plan created!',
      offersReadyToast: 'Promotional offers ready!',
      eveningUpdatedToast: 'Plan updated from evening feedback!',
      serverErrorFriendly: 'Server not reachable. Showing demo data.',
      btnUseDemoData: 'Use demo data'
    }
  };

  /* ------------------------------------------------------------------------
     3. CUSTOM HAND-DRAWN INLINE SVG ICONS (No stock icons)
     ------------------------------------------------------------------------ */
  const ICONS = {
    chai: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5Z"/><path d="M16 11h2.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 6c0-1.5 1-2 1-3.5"/><path d="M12 6c0-1.5 1-2 1-3.5"/><path d="M4 21h13"/></svg>`,
    camera: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H9l1.5-2h3L15 6h2.5A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="12.5" r="3.5"/></svg>`,
    photo: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 15-4.5-4.5L9 18"/></svg>`,
    mic: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3M8 21h8"/></svg>`,
    stop: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>`,
    spark: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 14.2 9.2 20.5 11.5 14.2 13.8 12 20 9.8 13.8 3.5 11.5 9.8 9.2 12 3Z"/></svg>`,
    plan: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/></svg>`,
    offers: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5V5.5A1.5 1.5 0 0 1 5.5 4h5l8.8 8.8a2 2 0 0 1 0 2.8l-3.7 3.7a2 2 0 0 1-2.8 0L4 10.5Z"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/></svg>`,
    evening: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 14.5A6.5 6.5 0 0 1 9.5 6.5c0-.6.1-1.2.3-1.8A7 7 0 1 0 19.3 14.2c-.6.2-1.2.3-1.8.3Z"/></svg>`,
    copy: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>`,
    plus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
    minus: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 12h14"/></svg>`,
    play: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M7 5.5 18.5 12 7 18.5V5.5Z" fill="currentColor"/></svg>`,
    train: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M9 17l-2 3M15 17l2 3"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/></svg>`,
    edit: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 5.5 18.5 8.5 8 19H5v-3L15.5 5.5Z"/></svg>`,
    check: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>`,
    home: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/></svg>`,
    log: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="16" rx="2.5"/><path d="M9 9h6M9 13h6M9 17h4"/></svg>`,
    user: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`
  };

  const STORAGE_KEYS = {
    vendor: 'stall_copilot_vendor',
    profile: 'stall_copilot_profile'
  };

  function loadStoredJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveStoredJson(key, val) {
    try {
      window.localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  const savedProfile = loadStoredJson(STORAGE_KEYS.profile, {
    language: 'mr',
    stall_type: 'Chai & Snacks Stall',
    station: '',
    completed: false
  });

  const savedVendor = loadStoredJson(STORAGE_KEYS.vendor, null);

  /* ------------------------------------------------------------------------
     4. APPLICATION STATE
     ------------------------------------------------------------------------ */
  const state = {
    lang: savedProfile.language || 'mr',
    route: 'hero',
    isDemoMode: false,
    vendor: savedVendor,
    profile: savedProfile,
    onboardingStep: 1,
    photoPreviewUrl: '',
    photoFile: null,
    audioBlob: null,
    transcript: '',
    eveningAudioBlob: null,
    eveningTranscript: '',
    vendorBusyWindow: '',
    recordingTarget: null, // 'setup' | 'evening' | null
    catalog: null,
    plan: null,
    offers: null,
    eveningUpdate: null,
    activityLog: [],
    lastBanner: null,
    copiedOfferIdx: null
  };

  let activeRecorder = null;
  let activeRecognition = null;
  let toastTimer = null;
  let copiedStampTimer = null;

  function t(key) {
    return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /* ------------------------------------------------------------------------
     5. UI HELPERS (Loading, Toast, Banners, Icons)
     ------------------------------------------------------------------------ */
  function showLoading(messageKey) {
    const overlay = document.getElementById('loading-overlay');
    const textEl = document.getElementById('loading-text');
    if (textEl) textEl.textContent = t(messageKey || 'loadingDefault');
    if (overlay) overlay.hidden = false;
  }

  function hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.hidden = true;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function launchPaperConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    const colors = ['#E8602C', '#FBE7A1', '#1F3D36', '#FFF8E6'];
    for (let i = 0; i < 24; i++) {
      const piece = document.createElement('span');
      piece.className = 'paper-flag-piece';
      piece.style.left = `${(i * 4.2 + (i % 3) * 1.5).toFixed(1)}%`;
      piece.style.borderTopColor = colors[i % colors.length];
      piece.style.setProperty('--dx', `${((i % 2 === 0 ? 1 : -1) * (20 + (i % 5) * 16))}px`);
      piece.style.setProperty('--rot', `${(i % 2 === 0 ? 1 : -1) * (180 + i * 18)}deg`);
      piece.style.setProperty('--dur', `${(1.4 + (i % 4) * 0.22).toFixed(2)}s`);
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    setTimeout(() => {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 2300);
  }

  function clearBanner() {
    state.lastBanner = null;
    const region = document.getElementById('banner-region');
    if (region) region.innerHTML = '';
  }

  function showErrorBanner(messageKeyOrText, includeDemoBtn, isKey = false) {
    state.lastBanner = { keyOrText: messageKeyOrText, includeDemoBtn, isKey };
    const message = isKey ? t(messageKeyOrText) : messageKeyOrText;
    const region = document.getElementById('banner-region');
    if (!region) return;
    region.innerHTML = `
      <div class="alert-banner" role="alert">
        <span>${escapeHtml(message)}</span>
        ${
          includeDemoBtn
            ? `<button type="button" class="btn btn-primary" id="banner-demo-btn">
                 <span class="btn-icon" aria-hidden="true">${ICONS.play}</span>
                 <span>${escapeHtml(t('btnUseDemoData'))}</span>
               </button>`
            : ''
        }
      </div>
    `;
    const btn = document.getElementById('banner-demo-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        clearBanner();
        activateDemoMode();
      });
    }
  }

  function updateHeaderStaticUI() {
    document.documentElement.lang = state.lang;
    const badge = document.getElementById('demo-badge');
    if (badge) badge.hidden = !state.isDemoMode;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const active = btn.getAttribute('data-lang') === state.lang;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    document.querySelectorAll('.nav-pill').forEach((pill) => {
      const routeAttr = pill.getAttribute('data-route');
      const active = routeAttr === state.route || (routeAttr === 'today' && state.route === 'dashboard');
      pill.classList.toggle('active', active);
    });

    if (state.lastBanner && state.lastBanner.isKey) {
      showErrorBanner(state.lastBanner.keyOrText, state.lastBanner.includeDemoBtn, true);
    }
  }

  function hydrateStaticIcons() {
    const brandSlot = document.getElementById('brand-icon-slot');
    if (brandSlot) brandSlot.innerHTML = ICONS.chai;

    const demoSlot = document.getElementById('icon-demo-quick');
    if (demoSlot) demoSlot.innerHTML = ICONS.play;

    const cupSlot = document.getElementById('loading-cup-icon');
    if (cupSlot) cupSlot.innerHTML = ICONS.chai;

    const navMap = {
      dashboard: ICONS.home,
      setup: ICONS.camera,
      plan: ICONS.plan,
      offers: ICONS.offers,
      evening: ICONS.evening,
      log: ICONS.log
    };
    document.querySelectorAll('[data-nav-icon]').forEach((el) => {
      const key = el.getAttribute('data-nav-icon');
      if (navMap[key]) el.innerHTML = navMap[key];
    });
  }

  function appendActivityLog(text, logKey = null, count = null) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    state.activityLog.unshift({
      id: Date.now() + Math.random(),
      text,
      logKey,
      count,
      time: timeStr
    });
  }

  function formatLogText(entry) {
    if (entry.logKey) {
      const base = t(entry.logKey);
      return entry.count !== null && entry.count !== undefined ? `${base} ${entry.count}` : base;
    }
    const raw = String(entry.text || '');
    const mProd = raw.match(/Detected\s+(\d+)\s+products/i);
    if (mProd) return `${t('logDetectedPrefix')} ${mProd[1]}`;
    const mPlan = raw.match(/stock plan for\s+(\d+)\s+time slots/i);
    if (mPlan) return `${t('logPlanPrefix')} ${mPlan[1]}`;
    const mOffers = raw.match(/Generated\s+(\d+)\s+promotional offers/i);
    if (mOffers) return `${t('logOffersPrefix')} ${mOffers[1]}`;
    if (/evening/i.test(raw)) return t('logEveningDone');
    if (/stall profile/i.test(raw)) return t('logProfileDone');
    return raw;
  }

  /* ------------------------------------------------------------------------
     6. DEMO MODE LOADER & VOICE RECORDER HELPER
     ------------------------------------------------------------------------ */
  async function activateDemoMode() {
    clearBanner();
    showLoading('loadingDemo');
    try {
      await delay(950);
      state.isDemoMode = true;
      state.photoPreviewUrl = './demo/sample-stall.svg';
      state.catalog = clone(DEMO_DATA.catalog);
      state.transcript = state.catalog.transcript;
      state.plan = clone(DEMO_DATA.plan);
      state.offers = clone(DEMO_DATA.offers);
      state.eveningUpdate = clone(DEMO_DATA.evening_update);
      state.eveningTranscript = state.eveningUpdate.transcript;
      state.vendorBusyWindow = state.eveningUpdate.vendor_busy_window;
      state.activityLog = clone(DEMO_DATA.activity_log);
      render();
      showToast(t('demoLoadedToast'));
    } finally {
      hideLoading();
    }
  }

  function stopVoiceRecording() {
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      try {
        activeRecorder.stop();
      } catch (_) {}
    }
    if (activeRecognition) {
      try {
        activeRecognition.stop();
      } catch (_) {}
    }
    activeRecorder = null;
    activeRecognition = null;
    state.recordingTarget = null;
    render();
  }

  async function startVoiceRecording(target) {
    if (state.recordingTarget === target) {
      stopVoiceRecording();
      return;
    }
    if (state.recordingTarget) {
      stopVoiceRecording();
    }

    state.recordingTarget = target;
    render();

    // Try Web Speech API for live transcript if available
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = state.lang === 'hi' ? 'hi-IN' : state.lang === 'en' ? 'en-IN' : 'mr-IN';
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (evt) => {
          let combined = '';
          for (let i = 0; i < evt.results.length; i++) {
            combined += evt.results[i][0].transcript + ' ';
          }
          const clean = combined.trim();
          if (target === 'setup') state.transcript = clean;
          if (target === 'evening') state.eveningTranscript = clean;
          const ta = document.getElementById(target === 'setup' ? 'setup-transcript' : 'evening-transcript');
          if (ta) ta.value = clean;
        };
        rec.onerror = () => {};
        rec.start();
        activeRecognition = rec;
      } catch (_) {}
    }

    // Try MediaRecorder for real audio capture
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks = [];
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (target === 'setup') state.audioBlob = blob;
          if (target === 'evening') state.eveningAudioBlob = blob;
        };
        recorder.start();
        activeRecorder = recorder;
        return;
      } catch (err) {
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          stopVoiceRecording();
          showErrorBanner('micPermissionDenied', false, true);
          return;
        }
        // Fall back gracefully below
      }
    }

    // Fallback when mic is unavailable (e.g., desktop without mic or demo)
    showToast(t('micNotSupported'));
  }

  /* ------------------------------------------------------------------------
     7. REAL API INTEGRATION WITH FRIENDLY FALLBACK & ERROR HANDLING
     ------------------------------------------------------------------------ */
  async function apiFetch(url, options) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      if (!response.ok) {
        throw new Error('HTTP_' + response.status);
      }
      return await response.json();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function applyCatalogSuccess(data, isDemo) {
    state.catalog = data;
    state.isDemoMode = isDemo;
    if (data.transcript && !state.transcript.trim()) {
      state.transcript = data.transcript;
    }
    if (!state.photoPreviewUrl) {
      state.photoPreviewUrl = './demo/sample-stall.svg';
    }
    const count = Array.isArray(data.items) ? data.items.length : 0;
    appendActivityLog(`Detected ${count} products.`);
  }

  function applyPlanSuccess(data, isDemo) {
    state.plan = data;
    state.isDemoMode = isDemo;
    const count = Array.isArray(data.slots) ? data.slots.length : 0;
    appendActivityLog(`Created a stock plan for ${count} time slots.`);
  }

  function applyOffersSuccess(data, isDemo) {
    state.offers = data;
    state.isDemoMode = isDemo;
    const count = Array.isArray(data.offers) ? data.offers.length : 0;
    appendActivityLog(`Generated ${count} promotional offers.`);
  }

  function applyEveningSuccess(data, isDemo) {
    state.eveningUpdate = data;
    state.isDemoMode = isDemo;
    if (data.vendor_busy_window) {
      state.vendorBusyWindow = data.vendor_busy_window;
    }
    if (!state.plan) {
      state.plan = clone(DEMO_DATA.plan);
    }
    if (Array.isArray(data.plan_changes) && data.plan_changes.length && state.plan.slots) {
      const eveningSlot = state.plan.slots.find((s) => s.intensity === 'busy' && String(s.time).startsWith('17'));
      if (eveningSlot && Array.isArray(eveningSlot.stock)) {
        data.plan_changes.forEach((chg) => {
          const match = String(chg.change || '').match(/([+-]?\d+)/);
          const delta = match ? Number(match[1]) : 0;
          if (!delta) return;
          const targetItem = eveningSlot.stock.find(
            (st) => st.item.toLowerCase() === String(chg.item || '').toLowerCase()
          );
          if (targetItem) {
            targetItem.qty = Math.max(0, targetItem.qty + delta);
          }
        });
      }
    }
    appendActivityLog('Updated tomorrow plan from evening feedback.');
  }

  async function runDetectCatalog() {
    clearBanner();
    showLoading('loadingCatalog');
    try {
      const formData = new FormData();
      if (state.photoFile) formData.append('photo', state.photoFile);
      if (state.audioBlob) formData.append('audio', state.audioBlob, 'voice.webm');
      if (state.transcript.trim()) formData.append('transcript', state.transcript.trim());

      const data = await apiFetch('/catalog', { method: 'POST', body: formData });
      if (!data || !Array.isArray(data.items)) {
        throw new Error('INVALID_CATALOG_RESPONSE');
      }
      applyCatalogSuccess(data, false);
      render();
      showToast(t('catalogReadyToast'));
    } catch (_) {
      const fallback = clone(DEMO_DATA.catalog);
      if (state.transcript.trim()) fallback.transcript = state.transcript.trim();
      applyCatalogSuccess(fallback, true);
      render();
      showErrorBanner('serverErrorFriendly', true, true);
    } finally {
      hideLoading();
    }
  }

  async function runGeneratePlan() {
    clearBanner();
    showLoading('loadingPlan');
    try {
      const payload = {
        stall_type: state.catalog?.stall_type || DEMO_DATA.catalog.stall_type
      };
      if (state.vendorBusyWindow.trim()) {
        payload.vendor_busy_window = state.vendorBusyWindow.trim();
      }
      const data = await apiFetch('/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!data || !Array.isArray(data.slots)) {
        throw new Error('INVALID_PLAN_RESPONSE');
      }
      applyPlanSuccess(data, false);
      navigate('plan');
      showToast(t('planReadyToast'));
    } catch (_) {
      const fallback = clone(DEMO_DATA.plan);
      if (state.catalog?.stall_type) fallback.stall_type = state.catalog.stall_type;
      if (state.vendorBusyWindow.trim()) fallback.rush_source = 'vendor';
      applyPlanSuccess(fallback, true);
      navigate('plan');
      showErrorBanner('serverErrorFriendly', true, true);
    } finally {
      hideLoading();
    }
  }

  async function runGenerateOffers() {
    clearBanner();
    showLoading('loadingOffers');
    try {
      const planPayload = state.plan || clone(DEMO_DATA.plan);
      const data = await apiFetch('/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(planPayload)
      });
      if (!data || !Array.isArray(data.offers)) {
        throw new Error('INVALID_OFFERS_RESPONSE');
      }
      applyOffersSuccess(data, false);
      navigate('offers');
      showToast(t('offersReadyToast'));
    } catch (_) {
      applyOffersSuccess(clone(DEMO_DATA.offers), true);
      navigate('offers');
      showErrorBanner('serverErrorFriendly', true, true);
    } finally {
      hideLoading();
    }
  }

  async function runEveningUpdate() {
    clearBanner();
    showLoading('loadingEvening');
    try {
      const formData = new FormData();
      if (state.eveningAudioBlob) {
        formData.append('audio', state.eveningAudioBlob, 'evening.webm');
      }
      const textFeedback = state.eveningTranscript.trim() || DEMO_DATA.evening_update.transcript;
      formData.append('text', textFeedback);

      const data = await apiFetch('/update', { method: 'POST', body: formData });
      if (!data || !Array.isArray(data.plan_changes)) {
        throw new Error('INVALID_UPDATE_RESPONSE');
      }
      applyEveningSuccess(data, false);
      render();
      launchPaperConfetti();
      showToast(t('eveningUpdatedToast'));
    } catch (_) {
      const fallback = clone(DEMO_DATA.evening_update);
      if (state.eveningTranscript.trim()) {
        fallback.transcript = state.eveningTranscript.trim();
      } else {
        state.eveningTranscript = fallback.transcript;
      }
      applyEveningSuccess(fallback, true);
      render();
      launchPaperConfetti();
      showErrorBanner('serverErrorFriendly', true, true);
    } finally {
      hideLoading();
    }
  }

  /* ------------------------------------------------------------------------
     8. VIEW RENDERERS (Setup, Plan, Offers, Evening)
     ------------------------------------------------------------------------ */
  function renderHeroView() {
    const flags = Array.from({ length: 16 }, () => '<span class="bunting-flag"></span>').join('');
    return `
      <section class="hero-stage" id="hero-stage" aria-labelledby="hero-heading">
        <div class="hero-bg-wrap" aria-hidden="true">
          <img src="./hero.jpg" alt="" class="hero-bg-img" id="hero-bg-img" />
        </div>
        <div class="hero-scrim" aria-hidden="true"></div>

        <!-- Swaying Bunting -->
        <div class="hero-bunting" aria-hidden="true">${flags}</div>

        <!-- CSS/SVG Metro Train sliding across -->
        <div class="hero-metro-track" aria-hidden="true">
          <div class="hero-metro-rail"></div>
          <svg class="hero-metro-train" viewBox="0 0 310 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="2" y="4" width="306" height="32" rx="12" fill="#1F3D36" stroke="#FFF8E6" stroke-width="2"/>
            <rect x="14" y="10" width="42" height="14" rx="4" fill="#FBE7A1"/>
            <rect x="66" y="10" width="48" height="14" rx="4" fill="#FBE7A1"/>
            <rect x="124" y="10" width="48" height="14" rx="4" fill="#FBE7A1"/>
            <rect x="182" y="10" width="48" height="14" rx="4" fill="#FBE7A1"/>
            <rect x="240" y="10" width="52" height="14" rx="4" fill="#FBE7A1"/>
            <rect x="4" y="28" width="302" height="4" fill="#E8602C"/>
          </svg>
        </div>

        <!-- Rising Chai Steam -->
        <div class="hero-steam-group" aria-hidden="true">
          <span class="hero-steam w1"></span>
          <span class="hero-steam w2"></span>
          <span class="hero-steam w3"></span>
        </div>

        <div class="hero-content">
          <span class="hero-kicker">
            <span aria-hidden="true">${ICONS.train}</span>
            <span>${escapeHtml(t('heroKicker'))}</span>
          </span>
          <h1 class="hero-title" id="hero-heading">${escapeHtml(t('heroTitle'))}</h1>
          <p class="hero-lead">${escapeHtml(t('heroLead'))}</p>

          <div class="action-row">
            <a href="${state.vendor ? (state.profile.completed ? '#today' : '#onboarding') : '#login'}" class="btn btn-primary" id="btn-hero-start">
              <span class="btn-icon" aria-hidden="true">${ICONS.user}</span>
              <span>${escapeHtml(t('heroBtnStart'))}</span>
            </a>
            <button type="button" class="btn btn-secondary" id="btn-hero-demo">
              <span class="btn-icon" aria-hidden="true">${ICONS.play}</span>
              <span>${escapeHtml(t('heroBtnDemo'))}</span>
            </button>
          </div>
        </div>
      </section>
    `;
  }

  function renderLoginView() {
    const existingName = state.vendor?.name || '';
    const existingPhone = state.vendor?.phone || '';

    return `
      <section class="auth-shell" aria-labelledby="login-heading">
        <div class="hand-card">
          <div class="page-header" style="margin-bottom: 0.75rem;">
            <div>
              <span class="tag">${escapeHtml(t('loginBadge'))}</span>
              <h1 class="page-title" id="login-heading" style="margin-top: 0.35rem;">${escapeHtml(t('loginTitle'))}</h1>
              <p class="page-subtitle">${escapeHtml(t('loginSub'))}</p>
            </div>
          </div>

          <form id="form-demo-login">
            <div style="margin-bottom: 0.9rem;">
              <label class="field-label" for="login-name">${escapeHtml(t('loginNameLabel'))}</label>
              <input
                type="text"
                id="login-name"
                class="hand-input"
                value="${escapeHtml(existingName)}"
                placeholder="${escapeHtml(t('loginNamePlaceholder'))}"
                required
              />
            </div>

            <div style="margin-bottom: 1.15rem;">
              <label class="field-label" for="login-phone">${escapeHtml(t('loginPhoneLabel'))}</label>
              <input
                type="tel"
                id="login-phone"
                class="hand-input"
                value="${escapeHtml(existingPhone)}"
                placeholder="${escapeHtml(t('loginPhonePlaceholder'))}"
                required
              />
            </div>

            <div class="action-row">
              <button type="submit" class="btn btn-primary" style="flex: 1 1 180px;">
                <span class="btn-icon" aria-hidden="true">${ICONS.user}</span>
                <span>${escapeHtml(t('btnDemoLogin'))}</span>
              </button>
              <button type="button" class="btn btn-outline" id="btn-guest-login" style="flex: 1 1 180px;">
                <span class="btn-icon" aria-hidden="true">${ICONS.spark}</span>
                <span>${escapeHtml(t('btnGuestLogin'))}</span>
              </button>
            </div>
          </form>
        </div>
      </section>
    `;
  }

  function renderOnboardingView() {
    const step = state.onboardingStep;
    const stallOptions = [
      { value: 'Chai & Snacks Stall', label: t('stallOptChai') },
      { value: 'Vada Pav & Samosa Cart', label: t('stallOptVada') },
      { value: 'Breakfast & Poha Corner', label: t('stallOptPoha') },
      { value: 'Fruit & Juice Stall', label: t('stallOptJuice') }
    ];
    const stationOptions = [
      { value: 'Civil Court Metro', label: t('stationCivilCourt') },
      { value: 'Swargate Metro', label: t('stationSwargate') },
      { value: 'Dadar Metro', label: t('stationDadar') },
      { value: 'Andheri Metro', label: t('stationAndheri') },
      { value: 'Vanaz Metro', label: t('stationVanaz') }
    ];

    let stepBody = '';
    if (step === 1) {
      stepBody = `
        <p class="field-label">${escapeHtml(t('onboardLangPrompt'))}</p>
        <div class="choice-grid">
          <button type="button" class="choice-btn ${state.lang === 'mr' ? 'selected' : ''}" data-ob-lang="mr">मराठी (Marathi)</button>
          <button type="button" class="choice-btn ${state.lang === 'hi' ? 'selected' : ''}" data-ob-lang="hi">हिंदी (Hindi)</button>
          <button type="button" class="choice-btn ${state.lang === 'en' ? 'selected' : ''}" data-ob-lang="en">English</button>
        </div>
        <div class="action-row" style="justify-content: flex-end;">
          <button type="button" class="btn btn-primary" id="btn-ob-next">
            <span class="btn-icon" aria-hidden="true">${ICONS.check}</span>
            <span>${escapeHtml(t('btnNextStep'))}</span>
          </button>
        </div>
      `;
    } else if (step === 2) {
      stepBody = `
        <p class="field-label">${escapeHtml(t('onboardStallPrompt'))}</p>
        <div class="choice-grid">
          ${stallOptions
            .map(
              (opt) => `
            <button type="button" class="choice-btn ${state.profile.stall_type === opt.value ? 'selected' : ''}" data-ob-stall="${escapeHtml(opt.value)}">
              ${escapeHtml(opt.label)}
            </button>`
            )
            .join('')}
        </div>
        <label class="field-label" for="ob-stall-input">${escapeHtml(t('onboardStallCustom'))}</label>
        <input type="text" id="ob-stall-input" class="hand-input" value="${escapeHtml(state.profile.stall_type || '')}" />
        <div class="action-row" style="justify-content: space-between; margin-top: 1rem;">
          <button type="button" class="btn btn-outline" id="btn-ob-prev">
            <span class="btn-icon" aria-hidden="true">${ICONS.minus}</span>
            <span>${escapeHtml(t('btnPrevStep'))}</span>
          </button>
          <button type="button" class="btn btn-primary" id="btn-ob-next">
            <span class="btn-icon" aria-hidden="true">${ICONS.check}</span>
            <span>${escapeHtml(t('btnNextStep'))}</span>
          </button>
        </div>
      `;
    } else {
      stepBody = `
        <p class="field-label">${escapeHtml(t('onboardStationPrompt'))}</p>
        <div class="choice-grid">
          ${stationOptions
            .map(
              (st) => `
            <button type="button" class="choice-btn ${state.profile.station === st.value ? 'selected' : ''}" data-ob-station="${escapeHtml(st.value)}">
              <span aria-hidden="true">${ICONS.train}</span>
              <span>${escapeHtml(st.label)}</span>
            </button>`
            )
            .join('')}
        </div>
        <label class="field-label" for="ob-station-input">${escapeHtml(t('onboardStationCustom'))}</label>
        <input type="text" id="ob-station-input" class="hand-input" value="${escapeHtml(state.profile.station || '')}" placeholder="${escapeHtml(t('defaultStation'))}" />
        <div class="action-row" style="justify-content: space-between; margin-top: 1rem;">
          <button type="button" class="btn btn-outline" id="btn-ob-prev">
            <span class="btn-icon" aria-hidden="true">${ICONS.minus}</span>
            <span>${escapeHtml(t('btnPrevStep'))}</span>
          </button>
          <button type="button" class="btn btn-primary" id="btn-ob-finish">
            <span class="btn-icon" aria-hidden="true">${ICONS.spark}</span>
            <span>${escapeHtml(t('btnFinishOnboard'))}</span>
          </button>
        </div>
      `;
    }

    return `
      <section class="auth-shell" aria-labelledby="onboard-heading">
        <div class="hand-card">
          <h1 class="page-title" id="onboard-heading">${escapeHtml(t('onboardTitle'))}</h1>
          <div class="wizard-steps-bar" aria-label="Onboarding progress">
            <div class="wizard-step-pill ${step === 1 ? 'active' : step > 1 ? 'done' : ''}">${escapeHtml(t('onboardStep1'))}</div>
            <div class="wizard-step-pill ${step === 2 ? 'active' : step > 2 ? 'done' : ''}">${escapeHtml(t('onboardStep2'))}</div>
            <div class="wizard-step-pill ${step === 3 ? 'active' : ''}">${escapeHtml(t('onboardStep3'))}</div>
          </div>
          ${stepBody}
        </div>
      </section>
    `;
  }

  function renderDashboardView() {
    const itemCount = state.catalog?.items?.length || 0;
    const hasCatalog = itemCount > 0;
    const hasPlan = Boolean(state.plan?.slots?.length);
    const hasOffers = Boolean(state.offers?.offers?.length);
    const hasEvening = Boolean(state.eveningUpdate);
    const stallType = state.catalog?.stall_type || state.profile?.stall_type || t('defaultStallType');
    const stationName = state.profile?.station || t('defaultStation');
    const vendorName = state.vendor?.name ? ` (${state.vendor.name})` : '';

    return `
      <section aria-labelledby="dash-heading">
        <div class="hand-card welcome-banner">
          <div>
            <h1 class="page-title" id="dash-heading">${escapeHtml(t('dashWelcomeTitle'))}${escapeHtml(vendorName)}</h1>
            <p class="page-subtitle">${escapeHtml(t('dashWelcomeSub'))}</p>
          </div>
          <div class="action-row">
            <button type="button" class="btn btn-primary" id="btn-dash-demo">
              <span class="btn-icon" aria-hidden="true">${ICONS.play}</span>
              <span>${escapeHtml(t('demoModeBtn'))}</span>
            </button>
            <a href="#login" class="btn btn-outline">
              <span class="btn-icon" aria-hidden="true">${ICONS.user}</span>
              <span>${escapeHtml(t('btnEditProfile'))}</span>
            </a>
            <a href="#onboarding" class="btn btn-outline" id="btn-dash-onboard">
              <span class="btn-icon" aria-hidden="true">${ICONS.edit}</span>
              <span>${escapeHtml(t('btnRevisitOnboard'))}</span>
            </a>
          </div>
        </div>

        <div class="grid-2">
          <div class="hand-card">
            <h2>${escapeHtml(t('dashStallInfo'))}</h2>
            <div class="product-meta">
              <span class="tag">${escapeHtml(t('dashStallTypeLabel'))}: ${escapeHtml(stallType)}</span>
              <span class="tag">${escapeHtml(t('dashStationLabel'))}: ${escapeHtml(stationName)}</span>
              <span class="tag">${escapeHtml(t('dashItemsCountLabel'))}: ${itemCount}</span>
            </div>
          </div>

          <div class="hand-card">
            <h2>${escapeHtml(t('dashTodayStatus'))}</h2>
            <div class="status-pills">
              <div class="status-step ${hasCatalog ? 'done' : ''}">
                <span aria-hidden="true">${hasCatalog ? ICONS.check : ICONS.camera}</span>
                <span>${escapeHtml(t('dashStepCatalog'))}: ${escapeHtml(hasCatalog ? t('dashStatusDone') : t('dashStatusPending'))}</span>
              </div>
              <div class="status-step ${hasPlan ? 'done' : ''}">
                <span aria-hidden="true">${hasPlan ? ICONS.check : ICONS.plan}</span>
                <span>${escapeHtml(t('dashStepPlan'))}: ${escapeHtml(hasPlan ? t('dashStatusDone') : t('dashStatusPending'))}</span>
              </div>
              <div class="status-step ${hasOffers ? 'done' : ''}">
                <span aria-hidden="true">${hasOffers ? ICONS.check : ICONS.offers}</span>
                <span>${escapeHtml(t('dashStepOffers'))}: ${escapeHtml(hasOffers ? t('dashStatusDone') : t('dashStatusPending'))}</span>
              </div>
              <div class="status-step ${hasEvening ? 'done' : ''}">
                <span aria-hidden="true">${hasEvening ? ICONS.check : ICONS.evening}</span>
                <span>${escapeHtml(t('dashStepEvening'))}: ${escapeHtml(hasEvening ? t('dashStatusDone') : t('dashStatusPending'))}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="hand-card">
          <h2>${escapeHtml(t('dashQuickActions'))}</h2>
          <div class="quick-actions-grid">
            <a href="#setup" class="action-tile">
              <span class="action-tile-icon" aria-hidden="true">${ICONS.camera}</span>
              <span class="action-tile-text">
                <span>${escapeHtml(t('navSetup'))}</span>
                <span class="action-tile-sub">${escapeHtml(t('dashActionSetupSub'))}</span>
              </span>
            </a>
            <a href="#plan" class="action-tile">
              <span class="action-tile-icon" aria-hidden="true">${ICONS.plan}</span>
              <span class="action-tile-text">
                <span>${escapeHtml(t('navPlan'))}</span>
                <span class="action-tile-sub">${escapeHtml(t('dashActionPlanSub'))}</span>
              </span>
            </a>
            <a href="#offers" class="action-tile">
              <span class="action-tile-icon" aria-hidden="true">${ICONS.offers}</span>
              <span class="action-tile-text">
                <span>${escapeHtml(t('navOffers'))}</span>
                <span class="action-tile-sub">${escapeHtml(t('dashActionOffersSub'))}</span>
              </span>
            </a>
            <a href="#evening" class="action-tile">
              <span class="action-tile-icon" aria-hidden="true">${ICONS.evening}</span>
              <span class="action-tile-text">
                <span>${escapeHtml(t('navEvening'))}</span>
                <span class="action-tile-sub">${escapeHtml(t('dashActionEveningSub'))}</span>
              </span>
            </a>
          </div>
        </div>
      </section>
    `;
  }

  function renderHowView() {
    const entries = state.activityLog || [];
    const steps = [
      { num: 1, icon: ICONS.camera, title: t('howStep1Title'), desc: t('howStep1Desc'), href: '#setup', btn: t('navSetup') },
      { num: 2, icon: ICONS.mic, title: t('howStep2Title'), desc: t('howStep2Desc'), href: '#setup', btn: t('navSetup') },
      { num: 3, icon: ICONS.plan, title: t('howStep3Title'), desc: t('howStep3Desc'), href: '#plan', btn: t('navPlan') },
      { num: 4, icon: ICONS.offers, title: t('howStep4Title'), desc: t('howStep4Desc'), href: '#offers', btn: t('navOffers') },
      { num: 5, icon: ICONS.evening, title: t('howStep5Title'), desc: t('howStep5Desc'), href: '#evening', btn: t('navEvening') }
    ];

    return `
      <section aria-labelledby="how-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="how-heading">${escapeHtml(t('howTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('howSubtitle'))}</p>
          </div>
          <button type="button" class="btn btn-primary" id="btn-how-demo">
            <span class="btn-icon" aria-hidden="true">${ICONS.play}</span>
            <span>${escapeHtml(t('howBtnTryDemo'))}</span>
          </button>
        </div>

        <div class="how-flow-grid">
          ${steps
            .map(
              (s) => `
            <article class="how-step-card">
              <div>
                <div class="how-step-head">
                  <span class="how-step-num">${s.num}</span>
                  <h2 style="margin:0; font-size: 1.2rem;">${escapeHtml(s.title)}</h2>
                </div>
                <p class="how-step-desc" style="margin-top: 0.55rem;">${escapeHtml(s.desc)}</p>
              </div>
              <a href="${s.href}" class="btn btn-outline">
                <span class="btn-icon" aria-hidden="true">${s.icon}</span>
                <span>${escapeHtml(s.btn)}</span>
              </a>
            </article>`
            )
            .join('')}
        </div>

        <div class="hand-card">
          <div class="page-header" style="margin-bottom: 0.75rem;">
            <h2 style="margin:0;">${escapeHtml(t('howLiveLogTitle'))}</h2>
            ${
              entries.length
                ? `<button type="button" class="btn btn-outline" id="btn-clear-log">
                     <span class="btn-icon" aria-hidden="true">${ICONS.log}</span>
                     <span>${escapeHtml(t('logClearBtn'))}</span>
                   </button>`
                : ''
            }
          </div>
          ${
            entries.length === 0
              ? `<p>${escapeHtml(t('logEmpty'))}</p>`
              : `<div class="log-list">
                   ${entries
                     .map(
                       (entry, idx) => `
                     <div class="log-item ${idx === 0 ? 'log-item-latest' : ''}">
                       <div class="log-item-main">
                         <span class="tag">${ICONS.spark}</span>
                         <span class="${idx === 0 ? 'log-typing' : ''}">${escapeHtml(formatLogText(entry))}</span>
                       </div>
                       <span class="log-time">${escapeHtml(entry.time || '')}</span>
                     </div>`
                     )
                     .join('')}
                 </div>`
          }
        </div>
      </section>
    `;
  }

  function renderLogView() {
    const entries = state.activityLog || [];
    return `
      <section aria-labelledby="log-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="log-heading">${escapeHtml(t('logTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('logSubtitle'))}</p>
          </div>
          ${
            entries.length
              ? `<button type="button" class="btn btn-outline" id="btn-clear-log">
                   <span class="btn-icon" aria-hidden="true">${ICONS.log}</span>
                   <span>${escapeHtml(t('logClearBtn'))}</span>
                 </button>`
              : ''
          }
        </div>

        <div class="hand-card">
          ${
            entries.length === 0
              ? `<p>${escapeHtml(t('logEmpty'))}</p>`
              : `<div class="log-list">
                   ${entries
                     .map(
                       (entry, idx) => `
                     <div class="log-item ${idx === 0 ? 'log-item-latest' : ''}">
                       <div class="log-item-main">
                         <span class="tag">${ICONS.spark}</span>
                         <span class="${idx === 0 ? 'log-typing' : ''}">${escapeHtml(formatLogText(entry))}</span>
                       </div>
                       <span class="log-time">${escapeHtml(entry.time || '')}</span>
                     </div>`
                     )
                     .join('')}
                 </div>`
          }
        </div>
      </section>
    `;
  }

  function renderSetupView() {
    const items = state.catalog ? state.catalog.items : [];
    const isRec = state.recordingTarget === 'setup';

    return `
      <section aria-labelledby="setup-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="setup-heading">${escapeHtml(t('setupTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('setupSubtitle'))}</p>
          </div>
          <span class="estimate-stamp">
            <span aria-hidden="true">${ICONS.edit}</span>
            <span>${escapeHtml(t('estimateNote'))}</span>
          </span>
        </div>

        <div class="grid-2">
          <!-- Photo Upload Card -->
          <div class="hand-card">
            <h2>${escapeHtml(t('photoHeading'))}</h2>
            <div class="upload-zone">
              ${
                state.photoPreviewUrl
                  ? `<img src="${escapeHtml(state.photoPreviewUrl)}" alt="Stall preview" class="photo-preview" />`
                  : `<p>${escapeHtml(t('photoEmpty'))}</p>`
              }
              <div class="action-row">
                <label class="btn btn-primary" for="input-stall-photo">
                  <span class="btn-icon" aria-hidden="true">${ICONS.photo}</span>
                  <span>${escapeHtml(t('btnUploadPhoto'))}</span>
                </label>
                <input id="input-stall-photo" class="hidden-file-input" type="file" accept="image/*" />

                <label class="btn btn-outline" for="input-stall-camera">
                  <span class="btn-icon" aria-hidden="true">${ICONS.camera}</span>
                  <span>${escapeHtml(t('btnTakePhoto'))}</span>
                </label>
                <input id="input-stall-camera" class="hidden-file-input" type="file" accept="image/*" capture="environment" />

                <button type="button" class="btn btn-outline" id="btn-sample-photo">
                  <span class="btn-icon" aria-hidden="true">${ICONS.chai}</span>
                  <span>${escapeHtml(t('btnSamplePhoto'))}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Voice Recording & Transcript Card -->
          <div class="hand-card">
            <h2>${escapeHtml(t('voiceHeading'))}</h2>
            <div class="action-row" style="margin-bottom: 0.85rem;">
              <button type="button" class="btn ${isRec ? 'btn-recording' : 'btn-secondary'}" id="btn-setup-mic">
                <span class="btn-icon" aria-hidden="true">${isRec ? ICONS.stop : ICONS.mic}</span>
                <span>${escapeHtml(isRec ? t('btnStopMic') : t('btnStartMic'))}</span>
              </button>

              <button type="button" class="btn btn-primary" id="btn-detect-catalog">
                <span class="btn-icon" aria-hidden="true">${ICONS.spark}</span>
                <span>${escapeHtml(t('btnDetectCatalog'))}</span>
              </button>
            </div>

            <label class="field-label" for="setup-transcript">${escapeHtml(t('transcriptLabel'))}</label>
            <textarea
              id="setup-transcript"
              class="hand-textarea"
              placeholder="${escapeHtml(t('transcriptPlaceholder'))}"
            >${escapeHtml(state.transcript)}</textarea>
          </div>
        </div>

        <!-- Detected Product Catalogue -->
        <div class="hand-card">
          <div class="page-header" style="margin-bottom: 0.75rem;">
            <h2>${escapeHtml(t('catalogueHeading'))} (${items.length})</h2>
            ${
              items.length
                ? `<button type="button" class="btn btn-primary" id="btn-build-plan">
                     <span class="btn-icon" aria-hidden="true">${ICONS.plan}</span>
                     <span>${escapeHtml(t('btnBuildPlan'))}</span>
                   </button>`
                : ''
            }
          </div>

          ${
            items.length === 0
              ? `<p>${escapeHtml(t('emptyCatalog'))}</p>`
              : `<div>
                  ${items
                    .map(
                      (item, idx) => `
                    <div class="product-row pop-in" style="--i:${idx};">
                      <div>
                        <strong>${escapeHtml(item.name)}</strong>
                        <div class="product-meta">
                          <span class="tag">₹${escapeHtml(item.price_inr)}</span>
                          <span class="tag">${escapeHtml(item.category)}</span>
                        </div>
                      </div>
                      <div class="qty-stepper" aria-label="${escapeHtml(item.name)} quantity">
                        <button type="button" class="qty-btn" data-cat-dec="${idx}" aria-label="Decrease ${escapeHtml(item.name)}">
                          ${ICONS.minus}
                        </button>
                        <input
                          type="number"
                          min="0"
                          class="qty-value-input"
                          data-cat-input="${idx}"
                          value="${escapeHtml(item.est_stock)}"
                          aria-label="${escapeHtml(item.name)} quantity input"
                        />
                        <button type="button" class="qty-btn" data-cat-inc="${idx}" aria-label="Increase ${escapeHtml(item.name)}">
                          ${ICONS.plus}
                        </button>
                      </div>
                    </div>`
                    )
                    .join('')}
                </div>`
          }

          <!-- Quick Add Item -->
          <form id="form-add-item" class="action-row" style="margin-top: 0.9rem;">
            <input type="text" id="new-item-name" class="hand-input" style="flex:2 1 160px;" placeholder="${escapeHtml(t('newItemName'))}" required />
            <input type="number" id="new-item-price" class="hand-input" style="flex:1 1 90px;" min="1" placeholder="${escapeHtml(t('newItemPrice'))}" required />
            <input type="number" id="new-item-stock" class="hand-input" style="flex:1 1 90px;" min="1" placeholder="${escapeHtml(t('newItemStock'))}" required />
            <button type="submit" class="btn btn-outline">
              <span class="btn-icon" aria-hidden="true">${ICONS.plus}</span>
              <span>${escapeHtml(t('btnAddItem'))}</span>
            </button>
          </form>
        </div>
      </section>
    `;
  }

  function renderPlanView() {
    const plan = state.plan;
    const rushMap = {
      timetable: t('rushTimetable'),
      profile: t('rushProfile'),
      vendor: t('rushVendor')
    };

    return `
      <section aria-labelledby="plan-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="plan-heading">${escapeHtml(t('planTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('planSubtitle'))}</p>
          </div>
          <span class="estimate-stamp">
            <span aria-hidden="true">${ICONS.edit}</span>
            <span>${escapeHtml(t('estimateNote'))}</span>
          </span>
        </div>

        <div class="hand-card">
          <div class="action-row" style="justify-content: space-between;">
            <div style="flex: 1 1 240px;">
              <label class="field-label" for="input-busy-window">${escapeHtml(t('vendorWindowLabel'))}</label>
              <input
                type="text"
                id="input-busy-window"
                class="hand-input"
                value="${escapeHtml(state.vendorBusyWindow)}"
                placeholder="${escapeHtml(t('vendorWindowPlaceholder'))}"
              />
            </div>
            <div class="action-row" style="align-self: flex-end;">
              <button type="button" class="btn btn-outline" id="btn-refresh-plan">
                <span class="btn-icon" aria-hidden="true">${ICONS.train}</span>
                <span>${escapeHtml(t('btnRefreshPlan'))}</span>
              </button>
              <button type="button" class="btn btn-primary" id="btn-go-offers">
                <span class="btn-icon" aria-hidden="true">${ICONS.offers}</span>
                <span>${escapeHtml(t('btnGoOffers'))}</span>
              </button>
            </div>
          </div>

          ${
            plan
              ? `<div class="product-meta" style="margin-top: 0.75rem;">
                   <span class="tag">${escapeHtml(plan.stall_type)}</span>
                   <span class="tag">${escapeHtml(t('rushSourceLabel'))}: ${escapeHtml(rushMap[plan.rush_source] || plan.rush_source)}</span>
                 </div>`
              : ''
          }
        </div>

        ${
          !plan || !plan.slots || plan.slots.length === 0
            ? `<div class="hand-card"><p>${escapeHtml(t('emptyPlan'))}</p></div>`
            : `<div class="timeline">
                ${plan.slots
                  .map((slot, sIdx) => {
                    const isBusy = slot.intensity === 'busy' || /rush|peak/i.test(slot.label);
                    return `
                      <article class="slot-card slide-in-slot ${isBusy ? 'is-busy' : ''}" style="--i:${sIdx};">
                        <div class="slot-top">
                          <div>
                            <div class="slot-time">${escapeHtml(slot.time)}</div>
                            <h3>${escapeHtml(slot.label)}</h3>
                          </div>
                          <span class="tag ${isBusy ? 'tag-busy' : 'tag-slow'}">
                            ${escapeHtml(isBusy ? t('busyTag') : t('slowTag'))}
                          </span>
                        </div>

                        <div class="stock-edit-grid">
                          ${slot.stock
                            .map(
                              (st, iIdx) => `
                              <div class="stock-chip">
                                <strong>${escapeHtml(st.item)}</strong>
                                <div class="qty-stepper">
                                  <button type="button" class="qty-btn" data-slot-dec="${sIdx}:${iIdx}" aria-label="Decrease ${escapeHtml(st.item)}">
                                    ${ICONS.minus}
                                  </button>
                                  <input
                                    type="number"
                                    min="0"
                                    class="qty-value-input"
                                    data-slot-input="${sIdx}:${iIdx}"
                                    value="${escapeHtml(st.qty)}"
                                    aria-label="${escapeHtml(st.item)} planned quantity"
                                  />
                                  <button type="button" class="qty-btn" data-slot-inc="${sIdx}:${iIdx}" aria-label="Increase ${escapeHtml(st.item)}">
                                    ${ICONS.plus}
                                  </button>
                                </div>
                              </div>`
                            )
                            .join('')}
                        </div>

                        <p class="slot-reason">${escapeHtml(slot.action)}</p>
                      </article>
                    `;
                  })
                  .join('')}
              </div>`
        }
      </section>
    `;
  }

  function renderOffersView() {
    const offersList = state.offers && state.offers.offers ? state.offers.offers : [];

    return `
      <section aria-labelledby="offers-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="offers-heading">${escapeHtml(t('offersTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('offersSubtitle'))}</p>
          </div>
          <button type="button" class="btn btn-primary" id="btn-regen-offers">
            <span class="btn-icon" aria-hidden="true">${ICONS.spark}</span>
            <span>${escapeHtml(t('btnRegenerateOffers'))}</span>
          </button>
        </div>

        ${
          offersList.length === 0
            ? `<div class="hand-card"><p>${escapeHtml(t('emptyOffers'))}</p></div>`
            : `<div class="grid-cards">
                ${offersList
                  .map(
                    (offer, idx) => `
                  <article class="chalk-card">
                    ${
                      state.copiedOfferIdx === idx
                        ? `<span class="copied-stamp" aria-live="polite">${escapeHtml(t('copiedToast'))}</span>`
                        : ''
                    }
                    <div class="slot-top">
                      <span class="tag">${escapeHtml(offer.slot)}</span>
                      <span class="tag">${escapeHtml(offer.item)}</span>
                    </div>

                    <div class="offer-board-line" aria-label="${escapeHtml(t('boardPreview'))}">
                      ${escapeHtml(offer.board_line)}
                    </div>

                    <div class="offer-text-block">
                      <span class="offer-lang-label">${escapeHtml(t('labelMarathi'))}</span>
                      <p style="margin:0;">${escapeHtml(offer.text_mr)}</p>
                    </div>

                    <div class="offer-text-block">
                      <span class="offer-lang-label">${escapeHtml(t('labelHindi'))}</span>
                      <p style="margin:0;">${escapeHtml(offer.text_hi)}</p>
                    </div>

                    <div class="action-row" style="margin-top: 0.75rem;">
                      <button type="button" class="btn btn-primary" data-copy-offer="${idx}:mr">
                        <span class="btn-icon" aria-hidden="true">${ICONS.copy}</span>
                        <span>${escapeHtml(t('btnCopyMr'))}</span>
                      </button>
                      <button type="button" class="btn btn-outline" data-copy-offer="${idx}:hi">
                        <span class="btn-icon" aria-hidden="true">${ICONS.copy}</span>
                        <span>${escapeHtml(t('btnCopyHi'))}</span>
                      </button>
                      <button type="button" class="btn btn-outline" data-copy-offer="${idx}:board">
                        <span class="btn-icon" aria-hidden="true">${ICONS.copy}</span>
                        <span>${escapeHtml(t('btnCopyBoard'))}</span>
                      </button>
                    </div>
                  </article>`
                  )
                  .join('')}
              </div>`
        }
      </section>
    `;
  }

  function renderEveningView() {
    const isRec = state.recordingTarget === 'evening';
    const upd = state.eveningUpdate;

    return `
      <section aria-labelledby="evening-heading">
        <div class="page-header">
          <div>
            <h1 class="page-title" id="evening-heading">${escapeHtml(t('eveningTitle'))}</h1>
            <p class="page-subtitle">${escapeHtml(t('eveningSubtitle'))}</p>
          </div>
        </div>

        <div class="hand-card">
          <h2>${escapeHtml(t('eveningRecordHeading'))}</h2>
          <div class="action-row" style="margin-bottom: 0.85rem;">
            <button type="button" class="btn ${isRec ? 'btn-recording' : 'btn-secondary'}" id="btn-evening-mic">
              <span class="btn-icon" aria-hidden="true">${isRec ? ICONS.stop : ICONS.mic}</span>
              <span>${escapeHtml(isRec ? t('btnStopMic') : t('btnStartMic'))}</span>
            </button>
            <button type="button" class="btn btn-primary" id="btn-evening-submit">
              <span class="btn-icon" aria-hidden="true">${ICONS.check}</span>
              <span>${escapeHtml(t('btnUpdatePlan'))}</span>
            </button>
          </div>

          <label class="field-label" for="evening-transcript">${escapeHtml(t('transcriptLabel'))}</label>
          <textarea
            id="evening-transcript"
            class="hand-textarea"
            placeholder="${escapeHtml(t('eveningPlaceholder'))}"
          >${escapeHtml(state.eveningTranscript)}</textarea>
        </div>

        ${
          upd
            ? `<div class="grid-2">
                 <div class="hand-card">
                   <h3>${escapeHtml(t('soldOutHeading'))}</h3>
                   <div class="product-meta">
                     ${
                       upd.sold_out && upd.sold_out.length
                         ? upd.sold_out.map((x) => `<span class="tag tag-busy">${escapeHtml(x)}</span>`).join('')
                         : `<span>${escapeHtml(t('noneLabel'))}</span>`
                     }
                   </div>

                   <h3 style="margin-top: 1rem;">${escapeHtml(t('leftoverHeading'))}</h3>
                   <div class="product-meta">
                     ${
                       upd.leftover && upd.leftover.length
                         ? upd.leftover.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join('')
                         : `<span>${escapeHtml(t('noneLabel'))}</span>`
                     }
                   </div>

                   <h3 style="margin-top: 1rem;">${escapeHtml(t('busyWindowHeading'))}</h3>
                   <span class="tag">${escapeHtml(upd.vendor_busy_window || t('noneLabel'))}</span>
                 </div>

                 <div class="hand-card">
                   <h3>${escapeHtml(t('changesHeading'))}</h3>
                   ${
                     upd.plan_changes && upd.plan_changes.length
                       ? upd.plan_changes
                           .map(
                             (c) => `
                           <div class="change-pill">
                             <strong>${escapeHtml(c.item)}</strong>
                             <span class="tag">${escapeHtml(c.change)}</span>
                           </div>`
                           )
                           .join('')
                       : `<p>${escapeHtml(t('noneLabel'))}</p>`
                   }
                 </div>
               </div>`
            : ''
        }
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     9. EVENT BINDING & HASH ROUTER
     ------------------------------------------------------------------------ */
  function bindViewEvents() {
    const heroStage = document.getElementById('hero-stage');
    const heroBg = document.getElementById('hero-bg-img');
    if (heroStage && heroBg && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      heroStage.addEventListener('pointermove', (e) => {
        const rect = heroStage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        heroBg.style.setProperty('--px', `${(-nx * 14).toFixed(1)}px`);
        heroBg.style.setProperty('--py', `${(-ny * 10).toFixed(1)}px`);
      });
    }

    const heroDemoBtn = document.getElementById('btn-hero-demo');
    if (heroDemoBtn) {
      heroDemoBtn.addEventListener('click', async () => {
        await activateDemoMode();
        navigate('today');
      });
    }

    // Login events (onboarding runs first time only)
    const loginForm = document.getElementById('form-demo-login');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('login-name').value.trim();
        const phone = document.getElementById('login-phone').value.trim();
        if (!name || !phone) return;
        state.vendor = { name, phone, guest: false };
        saveStoredJson(STORAGE_KEYS.vendor, state.vendor);
        if (state.profile && state.profile.completed) {
          navigate('today');
        } else {
          state.onboardingStep = 1;
          navigate('onboarding');
        }
      });
    }

    const guestBtn = document.getElementById('btn-guest-login');
    if (guestBtn) {
      guestBtn.addEventListener('click', () => {
        state.vendor = { name: t('guestVendorName'), phone: '', guest: true };
        saveStoredJson(STORAGE_KEYS.vendor, state.vendor);
        if (state.profile && state.profile.completed) {
          navigate('today');
        } else {
          state.onboardingStep = 1;
          navigate('onboarding');
        }
      });
    }

    const dashOnboardBtn = document.getElementById('btn-dash-onboard');
    if (dashOnboardBtn) {
      dashOnboardBtn.addEventListener('click', () => {
        state.onboardingStep = 1;
      });
    }

    // Onboarding events
    document.querySelectorAll('[data-ob-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.getAttribute('data-ob-lang') || 'mr';
        state.lang = chosen;
        state.profile.language = chosen;
        render();
      });
    });

    document.querySelectorAll('[data-ob-stall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.profile.stall_type = btn.getAttribute('data-ob-stall') || 'Chai & Snacks Stall';
        render();
      });
    });

    const obStallIn = document.getElementById('ob-stall-input');
    if (obStallIn) {
      obStallIn.addEventListener('input', (e) => {
        state.profile.stall_type = e.target.value;
      });
    }

    document.querySelectorAll('[data-ob-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.profile.station = btn.getAttribute('data-ob-station') || '';
        render();
      });
    });

    const obStationIn = document.getElementById('ob-station-input');
    if (obStationIn) {
      obStationIn.addEventListener('input', (e) => {
        state.profile.station = e.target.value;
      });
    }

    const obNextBtn = document.getElementById('btn-ob-next');
    if (obNextBtn) {
      obNextBtn.addEventListener('click', () => {
        state.onboardingStep = Math.min(3, state.onboardingStep + 1);
        render();
      });
    }

    const obPrevBtn = document.getElementById('btn-ob-prev');
    if (obPrevBtn) {
      obPrevBtn.addEventListener('click', () => {
        state.onboardingStep = Math.max(1, state.onboardingStep - 1);
        render();
      });
    }

    const obFinishBtn = document.getElementById('btn-ob-finish');
    if (obFinishBtn) {
      obFinishBtn.addEventListener('click', () => {
        state.profile.language = state.lang;
        state.profile.completed = true;
        saveStoredJson(STORAGE_KEYS.profile, state.profile);
        appendActivityLog(
          `Set up stall profile: ${state.profile.stall_type || 'Street Stall'} (${state.profile.station || 'Metro Gate'}).`
        );
        navigate('today');
      });
    }

    const howDemoBtn = document.getElementById('btn-how-demo');
    if (howDemoBtn) {
      howDemoBtn.addEventListener('click', activateDemoMode);
    }

    const dashDemoBtn = document.getElementById('btn-dash-demo');
    if (dashDemoBtn) {
      dashDemoBtn.addEventListener('click', activateDemoMode);
    }

    const clearLogBtn = document.getElementById('btn-clear-log');
    if (clearLogBtn) {
      clearLogBtn.addEventListener('click', () => {
        state.activityLog = [];
        render();
      });
    }

    // Setup events
    const photoIn = document.getElementById('input-stall-photo');
    const camIn = document.getElementById('input-stall-camera');
    [photoIn, camIn].forEach((input) => {
      if (!input) return;
      input.addEventListener('change', (e) => {
        try {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          if (!file.type.startsWith('image/')) {
            showErrorBanner('cameraPermissionDenied', false, true);
            return;
          }
          state.photoFile = file;
          state.photoPreviewUrl = URL.createObjectURL(file);
          clearBanner();
          render();
        } catch (_) {
          showErrorBanner('cameraPermissionDenied', false, true);
        }
      });
      input.addEventListener('error', () => {
        showErrorBanner('cameraPermissionDenied', false, true);
      });
    });

    const sampleBtn = document.getElementById('btn-sample-photo');
    if (sampleBtn) {
      sampleBtn.addEventListener('click', () => {
        state.photoFile = null;
        state.photoPreviewUrl = './demo/sample-stall.svg';
        render();
      });
    }

    const setupTranscript = document.getElementById('setup-transcript');
    if (setupTranscript) {
      setupTranscript.addEventListener('input', (e) => {
        state.transcript = e.target.value;
      });
    }

    const setupMicBtn = document.getElementById('btn-setup-mic');
    if (setupMicBtn) {
      setupMicBtn.addEventListener('click', () => startVoiceRecording('setup'));
    }

    const detectBtn = document.getElementById('btn-detect-catalog');
    if (detectBtn) {
      detectBtn.addEventListener('click', runDetectCatalog);
    }

    const buildPlanBtn = document.getElementById('btn-build-plan');
    if (buildPlanBtn) {
      buildPlanBtn.addEventListener('click', runGeneratePlan);
    }

    document.querySelectorAll('[data-cat-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cat-inc'));
        if (state.catalog && state.catalog.items[idx]) {
          state.catalog.items[idx].est_stock += 5;
          render();
        }
      });
    });

    document.querySelectorAll('[data-cat-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cat-dec'));
        if (state.catalog && state.catalog.items[idx]) {
          state.catalog.items[idx].est_stock = Math.max(0, state.catalog.items[idx].est_stock - 5);
          render();
        }
      });
    });

    document.querySelectorAll('[data-cat-input]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-cat-input'));
        if (state.catalog && state.catalog.items[idx]) {
          state.catalog.items[idx].est_stock = Math.max(0, Number(inp.value) || 0);
          render();
        }
      });
    });

    const addForm = document.getElementById('form-add-item');
    if (addForm) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('new-item-name').value.trim();
        const price = Number(document.getElementById('new-item-price').value);
        const stock = Number(document.getElementById('new-item-stock').value);
        if (!name || price <= 0 || stock < 0) return;
        if (!state.catalog) {
          state.catalog = { stall_type: 'Street Stall', language: state.lang, transcript: state.transcript, items: [] };
        }
        state.catalog.items.push({ name, price_inr: price, category: 'Custom', est_stock: stock });
        render();
      });
    }

    // Plan events
    const busyInput = document.getElementById('input-busy-window');
    if (busyInput) {
      busyInput.addEventListener('input', (e) => {
        state.vendorBusyWindow = e.target.value;
      });
    }

    const refreshPlanBtn = document.getElementById('btn-refresh-plan');
    if (refreshPlanBtn) {
      refreshPlanBtn.addEventListener('click', runGeneratePlan);
    }

    const goOffersBtn = document.getElementById('btn-go-offers');
    if (goOffersBtn) {
      goOffersBtn.addEventListener('click', runGenerateOffers);
    }

    document.querySelectorAll('[data-slot-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [sIdx, iIdx] = btn.getAttribute('data-slot-inc').split(':').map(Number);
        const entry = state.plan?.slots?.[sIdx]?.stock?.[iIdx];
        if (entry) {
          entry.qty += 5;
          render();
        }
      });
    });

    document.querySelectorAll('[data-slot-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [sIdx, iIdx] = btn.getAttribute('data-slot-dec').split(':').map(Number);
        const entry = state.plan?.slots?.[sIdx]?.stock?.[iIdx];
        if (entry) {
          entry.qty = Math.max(0, entry.qty - 5);
          render();
        }
      });
    });

    document.querySelectorAll('[data-slot-input]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const [sIdx, iIdx] = inp.getAttribute('data-slot-input').split(':').map(Number);
        const entry = state.plan?.slots?.[sIdx]?.stock?.[iIdx];
        if (entry) {
          entry.qty = Math.max(0, Number(inp.value) || 0);
          render();
        }
      });
    });

    // Offers events
    const regenOffersBtn = document.getElementById('btn-regen-offers');
    if (regenOffersBtn) {
      regenOffersBtn.addEventListener('click', runGenerateOffers);
    }

    document.querySelectorAll('[data-copy-offer]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [idxStr, mode] = btn.getAttribute('data-copy-offer').split(':');
        const idx = Number(idxStr);
        const offer = state.offers?.offers?.[idx];
        if (!offer) return;
        const text = mode === 'mr' ? offer.text_mr : mode === 'hi' ? offer.text_hi : offer.board_line;
        try {
          await navigator.clipboard.writeText(text);
        } catch (_) {
          // Fallback copy
          const temp = document.createElement('textarea');
          temp.value = text;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          document.body.removeChild(temp);
        }
        state.copiedOfferIdx = idx;
        clearTimeout(copiedStampTimer);
        copiedStampTimer = setTimeout(() => {
          state.copiedOfferIdx = null;
          if (state.route === 'offers') render();
        }, 2200);
        render();
        showToast(t('copiedToast'));
      });
    });

    // Evening events
    const evTranscript = document.getElementById('evening-transcript');
    if (evTranscript) {
      evTranscript.addEventListener('input', (e) => {
        state.eveningTranscript = e.target.value;
      });
    }

    const evMicBtn = document.getElementById('btn-evening-mic');
    if (evMicBtn) {
      evMicBtn.addEventListener('click', () => startVoiceRecording('evening'));
    }

    const evSubmitBtn = document.getElementById('btn-evening-submit');
    if (evSubmitBtn) {
      evSubmitBtn.addEventListener('click', runEveningUpdate);
    }
  }

  function render() {
    updateHeaderStaticUI();
    const main = document.getElementById('app-main');
    if (!main) return;

    if (state.route === 'hero') main.innerHTML = renderHeroView();
    else if (state.route === 'login') main.innerHTML = renderLoginView();
    else if (state.route === 'onboarding') main.innerHTML = renderOnboardingView();
    else if (state.route === 'today' || state.route === 'dashboard') main.innerHTML = renderDashboardView();
    else if (state.route === 'how') main.innerHTML = renderHowView();
    else if (state.route === 'plan') main.innerHTML = renderPlanView();
    else if (state.route === 'offers') main.innerHTML = renderOffersView();
    else if (state.route === 'evening') main.innerHTML = renderEveningView();
    else if (state.route === 'log') main.innerHTML = renderLogView();
    else main.innerHTML = renderSetupView();

    bindViewEvents();
  }

  function navigate(route) {
    const clean = String(route || '').replace(/^#?\/?/, '');
    const normalized = clean === 'dashboard' ? 'today' : clean;
    const valid = ['hero', 'login', 'onboarding', 'today', 'setup', 'plan', 'offers', 'evening', 'log', 'how'];
    const target = valid.includes(normalized) ? normalized : 'hero';
    state.route = target;
    const hashTarget = target === 'how' ? '#/how' : '#' + target;
    if (window.location.hash !== hashTarget) {
      window.location.hash = hashTarget;
    } else {
      render();
    }
  }

  function syncRouteFromHash() {
    const raw = (window.location.hash || '#hero').replace(/^#\/?/, '');
    const normalized = raw === 'dashboard' ? 'today' : raw;
    const valid = ['hero', 'login', 'onboarding', 'today', 'setup', 'plan', 'offers', 'evening', 'log', 'how'];
    state.route = valid.includes(normalized) ? normalized : 'hero';
    render();
  }

  function init() {
    hydrateStaticIcons();

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lang = btn.getAttribute('data-lang') || 'mr';
        render();
      });
    });

    const demoBtn = document.getElementById('btn-demo-mode');
    if (demoBtn) {
      demoBtn.addEventListener('click', activateDemoMode);
    }

    window.addEventListener('hashchange', syncRouteFromHash);
    syncRouteFromHash();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
