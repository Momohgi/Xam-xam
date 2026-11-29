import { StudySheet } from '../types/sheet';

export const SAMPLE_SHEETS: StudySheet[] = [
  {
    id: "sample-compta-1",
    createdAt: Date.now() - 3600000 * 2,
    subjectId: 0,
    subjectName: "Comptabilité & Analyse financière",
    chapterNumber: 2,
    chapterTitle: "Chapitre 2 : La gestion prévisionnelle des coûts & le seuil de rentabilité",
    pageRange: "Photos 1 à 4",
    detected_chapter: {
      has_chapter: true,
      chapter_number: 2,
      chapter_title: "La gestion prévisionnelle des coûts & le seuil de rentabilité"
    },
    cours_detaille: `I. DÉFINITION ET FONDEMENTS DU MODÈLE COÛT-VOLUME-PROFIT
Le seuil de rentabilité (SR) est défini dans le cahier de cours comme le niveau de chiffre d'affaires monétaire pour lequel la marge sur coûts variables dégagée par les opérations courantes absorbe exactement et intégralement le montant total des charges fixes de structure. À ce niveau strict d'activité, le résultat d'exploitation de l'entreprise est rigoureusement égal à zéro (Résultat = 0 €).

II. TYPOLOGIE RIGOUREUSE DES CHARGES D'EXPLOITATION
Le professeur insiste sur la bipartition fondamentale du compte de résultat différentiel :
1. Charges variables d'exploitation (CV) : charges qui varient de manière strictement proportionnelle au volume de vente ou de production (matières premières, emballages, commissions commerciales). Si les ventes doublent, les charges variables doublent.
2. Charges fixes de structure (CF) : charges indépendantes du volume d'activité sur le court terme (loyer des bâtiments, amortissements du matériel de bureau, salaires des administratifs). Elles restent constantes tant qu'aucun palier de capacité n'est franchi.

III. ÉTAPE LOGIQUE DE DÉMONSTRATION DES FORMULES
- Marge sur Coût Variable globale (MSCV) = Chiffre d'Affaires (CA) - Charges Variables (CV)
- Taux de MSCV = MSCV / CA = (CA - CV) / CA = 1 - (CV / CA)
- À l'équilibre : Résultat = MSCV - Charges Fixes = 0 => MSCV = Charges Fixes
- Par conséquent : Taux de MSCV × SR = Charges Fixes => SR = Charges Fixes / Taux de MSCV.`,
    title: "Le Seuil de Rentabilité & Compte de Résultat Différentiel",
    summary_audio: "Le seuil de rentabilité correspond au chiffre d'affaires exact pour lequel l'entreprise ne réalise ni bénéfice ni perte, c'est-à-dire où son résultat d'exploitation est égal à zéro. Il permet de mesurer le risque d'exploitation et de calculer le point mort en nombre de jours. Son calcul repose sur le compte de résultat différentiel, qui sépare rigoureusement les charges fixes indépendantes de l'activité, et les charges variables strictement proportionnelles aux ventes. Attention au piège classique d'examen : ne confondez jamais la marge sur coût variable unitaire avec le taux de marge sur coût variable !",
    tension: "Comment mesurer le niveau d'activité minimal en dessous duquel l'entreprise est en perte, et évaluer la sensibilité de son résultat face aux variations de chiffre d'affaires ?",
    noyau: "Le seuil de rentabilité (SR) est le chiffre d'affaires pour lequel la marge sur coûts variables (MSCV) absorbe exactement la totalité des charges fixes (CF), rendant le résultat nul (R = 0).",
    mecanisme: "1. Ventes (CA) - Charges Variables (CV) = Marge sur Coûts Variables (MSCV)\n2. Taux de MSCV (Tx) = MSCV / CA\n3. Seuil de Rentabilité (SR) = Charges Fixes / Tx MSCV\n4. Point Mort (en jours) = (SR / CA) × 360 jours (année commerciale)\n5. Indice de sécurité = (CA - SR) / CA",
    finalite: "Fixer des objectifs commerciaux réalistes, fixer le prix de vente plancher, piloter la rentabilité d'un nouveau produit et évaluer la marge de sécurité financière de l'entreprise.",
    limites: "Suppose une relation strictement linéaire des charges variables, ne tient pas compte des paliers de charges fixes en cas de dépassement de capacité de production, et néglige les variations de prix de vente.",
    specifique: {
      label: "Flux comptables & impact sur les états financiers",
      items: [
        "Origine : Décomposition des charges d'exploitation du compte de résultat par variabilité plutôt que par nature.",
        "Destination : Alimente le tableau de bord prévisionnel et l'analyse de sensibilité financière.",
        "Impact : Permet de calculer l'effet de levier opérationnel : % variation Résultat = Levier × % variation CA."
      ]
    },
    pieges_cours: [
      {
        piege: "Diviser les charges fixes par la marge en euros au lieu du taux de marge en pourcentage",
        pourquoi: "Diviser par la marge donne le seuil en volume (unités à vendre), alors que diviser par le taux donne le seuil en chiffre d'affaires (valeur monétaire)."
      },
      {
        piege: "Utiliser 365 jours pour le point mort au lieu des 360 jours comptables",
        pourquoi: "Le barème officiel des examens de gestion impose l'année commerciale standardisée à 360 jours sauf consigne explicite contraire."
      }
    ],
    pieges_hors_cours: [
      {
        piege: "Oublier d'intégrer les charges mixtes (semi-variables)",
        pourquoi: "Certaines charges comme l'électricité ou la téléphonie comportent un abonnement fixe et une part variable : elles doivent être ventilées au préalable."
      }
    ],
    cas_pratique: {
      enonce: "Une entreprise fabrique des sacoches. Prix de vente unitaire : 50 €. Coût variable unitaire : 20 €. Charges fixes annuelles : 180 000 €. Chiffre d'affaires annuel prévu : 400 000 € (8 000 sacoches). Calculez la MSCV unitaire, le taux de MSCV, le seuil de rentabilité en valeur, en volume, et la date du point mort.",
      etapes: [
        {
          numero: 1,
          titre: "Calcul de la Marge sur Coût Variable unitaire (MSCVu)",
          formule_ou_principe: "MSCVu = Prix de vente unitaire (PV) - Coût variable unitaire (CVu)",
          d_ou_vient_chaque_chiffre: "Le prix de vente unitaire (50 €) et le coût variable unitaire (20 €) sont directement extraits des données de production du cahier.",
          calcul_detaille: "MSCVu = 50 € - 20 € = 30 €",
          resultat: "30 € par sacoche",
          interpretation_du_prof: "Chaque sacoche vendue dégage 30 € de marge nette disponible pour absorber les charges fixes de structure."
        },
        {
          numero: 2,
          titre: "Calcul du Taux de Marge sur Coût Variable (Tx MSCV)",
          formule_ou_principe: "Tx MSCV = MSCVu / PV unitaire (ou MSCV totale / Chiffre d'Affaires total)",
          d_ou_vient_chaque_chiffre: "La marge unitaire de 30 € (étape 1) est rapportée au prix de vente unitaire de 50 €.",
          calcul_detaille: "Tx MSCV = 30 / 50 = 0,60 (soit 60 %)",
          resultat: "60 % (ou 0,60)",
          interpretation_du_prof: "Sur chaque tranche de 100 € de chiffre d'affaires réalisé, 60 € contribuent directement à la couverture des charges fixes."
        },
        {
          numero: 3,
          titre: "Calcul du Seuil de Rentabilité en valeur (SR en euros)",
          formule_ou_principe: "SR = Charges Fixes (CF) / Taux de MSCV",
          d_ou_vient_chaque_chiffre: "Les charges fixes de structure (180 000 €) sont fournies par l'énoncé ; le taux de MSCV (0,60) provient de l'étape 2.",
          calcul_detaille: "SR = 180 000 € / 0,60 = 300 000 €",
          resultat: "300 000 €",
          interpretation_du_prof: "L'entreprise doit obligatoirement réaliser au minimum 300 000 € de chiffre d'affaires pour que son résultat d'exploitation soit exactement nul (ni bénéfice, ni perte)."
        },
        {
          numero: 4,
          titre: "Calcul du Seuil de Rentabilité en volume (Quantité critique)",
          formule_ou_principe: "SR volume = SR en valeur / Prix unitaire (ou Charges Fixes / MSCVu)",
          d_ou_vient_chaque_chiffre: "Le seuil monétaire de 300 000 € (étape 3) est divisé par le prix unitaire de 50 € (ou 180 000 € / 30 €).",
          calcul_detaille: "SR volume = 300 000 / 50 = 6 000 sacoches",
          resultat: "6 000 unités",
          interpretation_du_prof: "À partir de la 6 001ème sacoche vendue, l'entreprise entre dans sa zone de rentabilité et commence à faire du profit."
        },
        {
          numero: 5,
          titre: "Calcul de la date du Point Mort (en jours et date calendaire)",
          formule_ou_principe: "Point Mort = (SR en valeur / CA annuel prévu) × 360 jours",
          d_ou_vient_chaque_chiffre: "SR (300 000 €), CA annuel prévu (400 000 €) et l'année commerciale standardisée de 360 jours exigée par le barème.",
          calcul_detaille: "Point Mort = (300 000 / 400 000) × 360 = 0,75 × 360 = 270 jours. 270 / 30 = 9 mois pleins écoulés.",
          resultat: "270 jours (30 septembre)",
          interpretation_du_prof: "Le point mort est franchi le 30 septembre au soir. Durant les 3 derniers mois (octobre, novembre, décembre), l'ensemble des ventes génère du bénéfice pur."
        }
      ],
      correction: "1. MSCV unitaire = 50 € - 20 € = 30 €.\n2. Taux de MSCV = 30 / 50 = 60 % (ou 0,60).\n3. Seuil de rentabilité en valeur = Charges Fixes / Taux MSCV = 180 000 / 0,60 = 300 000 €.\n4. Seuil en volume = SR / Prix unitaire = 300 000 / 50 = 6 000 sacoches (ou 180 000 / 30 €).\n5. Point mort = (300 000 / 400 000) × 360 jours = 270 jours (30 septembre)."
    },
    questions: [
      {
        q: "Que se passe-t-il pour le seuil de rentabilité si l'entreprise embauche un nouveau cadre salarié à 40 000 € par an ?",
        a: "Le cadre constitue une charge fixe supplémentaire (+40 000 €). Le montant du seuil de rentabilité augmentera proportionnellement (SR = 220 000 / 0,60 = 366 667 €), retardant le point mort."
      },
      {
        q: "Une entreprise ayant un taux de marge de 40% peut-elle être en déficit malgré une forte hausse de son chiffre d'affaires ?",
        a: "Oui, si le chiffre d'affaires total réalisé reste inférieur à son seuil de rentabilité, ou si l'augmentation des ventes a provoqué un saut de structure (embauches, loyers d'entrepôt) supérieur au gain de marge."
      },
      {
        q: "Pourquoi l'indice de sécurité est-il un meilleur indicateur du risque que le simple montant du seuil de rentabilité ?",
        a: "Parce qu'il est relatif au chiffre d'affaires réel de l'entreprise : un indice de 25% signifie que les ventes peuvent chuter de 25% avant que l'entreprise ne subisse sa première perte."
      },
      {
        q: "En quoi la méthode du coût variable diffère-t-elle de celle des coûts complets pour le calcul du résultat ?",
        a: "Le coût variable n'impute que les charges variables aux produits et traite les charges fixes de manière globale en fin de période, évitant ainsi le problème arbitraire des clés de répartition des frais généraux."
      },
      {
        q: "Si le prix de vente diminue de 10% sans réduction du coût variable, quel est l'impact sur le taux de MSCV ?",
        a: "La marge unitaire baisse fortement, donc le dénominateur et le numérateur se dégradent tous les deux : le taux de marge chute drastiquement, ce qui fait exploser le seuil de rentabilité nécessaire pour couvrir les charges fixes."
      }
    ],
    flashcards: [
      {
        front: "Formule du Seuil de Rentabilité (en valeur)",
        back: "SR = Charges Fixes / Taux de Marge sur Coût Variable"
      },
      {
        front: "Taux de Marge sur Coût Variable (Tx MSCV)",
        back: "Tx MSCV = (Chiffre d'Affaires - Charges Variables) / Chiffre d'Affaires"
      },
      {
        front: "Point Mort (en jours)",
        back: "Point Mort = (Seuil de Rentabilité / Chiffre d'Affaires) × 360 jours"
      },
      {
        front: "Marge de Sécurité",
        back: "Marge de Sécurité = Chiffre d'Affaires - Seuil de Rentabilité"
      },
      {
        front: "Indice de Sécurité",
        back: "Indice = (Chiffre d'Affaires - Seuil de Rentabilité) / Chiffre d'Affaires"
      },
      {
        front: "Seuil de Rentabilité en Volume",
        back: "Quantité au seuil = Charges Fixes / Marge sur Coût Variable Unitaire"
      }
    ],
    savedImages: [
      {
        mimeType: "image/svg+xml",
        data: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000' style='background:%23FFFDF7;font-family:serif;'><rect width='100%' height='100%' fill='%23FFFDF7'/><line x1='120' y1='0' x2='120' y2='1000' stroke='%23FFCCD5' stroke-width='2'/><pattern id='grid' width='100' height='32' patternUnits='userSpaceOnUse'><line x1='0' y1='32' x2='800' y2='32' stroke='%23E8EEF5' stroke-width='1.5'/></pattern><rect width='100%' height='100%' fill='url(%23grid)'/><text x='140' y='70' font-size='22' font-weight='bold' fill='%231B3B6F'>Chapitre 2 - Seuil de Rentabilit%C3%A9</text><text x='140' y='110' font-size='16' fill='%23222'>I. D%C3%A9finition : CA pour lequel R = 0</text><text x='140' y='145' font-size='15' fill='%232B5B84'>MSCV = CA - CV</text><text x='140' y='180' font-size='15' fill='%232B5B84'>Taux MSCV = MSCV / CA = (50 - 20)/50 = 60%</text><text x='140' y='215' font-size='16' font-weight='bold' fill='%23B22222'>SR = Charges Fixes / Taux MSCV</text><text x='140' y='250' font-size='15' fill='%23333'>SR = 180 000 / 0.60 = 300 000 %E2%82%AC</text><text x='140' y='290' font-size='15' fill='%231B3B6F'>Point Mort = (300 000 / 400 000) * 360 = 270 j</text><rect x='135' y='320' width='450' height='120' fill='%23FFFFE0' stroke='%23E0DC82'/><text x='150' y='350' font-size='14' font-weight='bold' fill='%23B8860B'>%E2%9A%A0%EF%B8%8F R%C3%A8gle du prof :</text><text x='150' y='380' font-size='13' fill='%23333'>Toujours utiliser l'ann%C3%A9e commerciale de 360 jours !</text><text x='150' y='410' font-size='13' fill='%23333'>Ne jamais diviser par 365 sur la copie.</text></svg>"
      },
      {
        mimeType: "image/svg+xml",
        data: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000' style='background:%23FFFDF7;font-family:serif;'><rect width='100%' height='100%' fill='%23FFFDF7'/><line x1='120' y1='0' x2='120' y2='1000' stroke='%23FFCCD5' stroke-width='2'/><pattern id='grid2' width='100' height='32' patternUnits='userSpaceOnUse'><line x1='0' y1='32' x2='800' y2='32' stroke='%23E8EEF5' stroke-width='1.5'/></pattern><rect width='100%' height='100%' fill='url(%23grid2)'/><text x='140' y='70' font-size='22' font-weight='bold' fill='%231B3B6F'>Application : Cas des Sacoches</text><text x='140' y='110' font-size='15' fill='%23333'>Prix unitaire = 50 %E2%82%AC | CV unitaire = 20 %E2%82%AC</text><text x='140' y='145' font-size='15' fill='%23333'>Charges fixes structure = 180 000 %E2%82%AC</text><text x='140' y='185' font-size='16' font-weight='bold' fill='%23006400'>R%C3%A9sultat : 6 000 sacs pour rentabilit%C3%A9</text><text x='140' y='225' font-size='14' fill='%23555'>Interpr%C3%A9tation : au-del%C3%A0 du 30 septembre,</text><text x='140' y='255' font-size='14' fill='%23555'>tout chiffre d'affaires g%C3%A9n%C3%A8re 60% de b%C3%A9n%C3%A9fice net.</text></svg>"
      }
    ],
    manque: []
  },
  {
    id: "sample-droit-1",
    createdAt: Date.now() - 3600000 * 5,
    subjectId: 12,
    subjectName: "Droit & Qualification juridique",
    chapterNumber: 4,
    chapterTitle: "Chapitre 4 : La responsabilité civile délictuelle et quasi-délictuelle",
    pageRange: "Photos 1 à 3",
    detected_chapter: {
      has_chapter: true,
      chapter_number: 4,
      chapter_title: "La responsabilité civile délictuelle et quasi-délictuelle"
    },
    cours_detaille: `I. POSITION DU PROBLÈME ET PRINCIPE DE NON-CUMUL
Le professeur rappelle que le droit français des obligations sépare strictement la responsabilité contractuelle (née de l'inexécution d'un contrat valablement formé) et la responsabilité extracontractuelle (née en dehors de tout lien contractuel entre l'auteur et la victime). Le principe prétorien de non-cumul interdit formellement à une partie à un contrat d'invoquer les règles délictuelles contre son cocontractant pour réparer un dommage causé par le contrat.

II. LE TEXTE FONDATEUR DU CAHIER : ARTICLE 1240 DU CODE CIVIL
"Tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé, à le réparer."
Cette disposition instaure un régime général de responsabilité pour faute personnelle.

III. LES TROIS CONDITIONS CUMULATIVES IMPOSÉES PAR LE PROFESSEUR
1. La faute (matérielle ou d'omission) : violation d'une règle de conduite préexistante (manquement à une loi, un décret, une règle de prudence ou négligence caractérisée).
2. Le préjudice réparable : il doit présenter quatre caractères indispensables : certain (non éventuel), direct (résultat de la faute), légitime (intérêt juridiquement protégé) et personnel.
3. Le lien de causalité direct et certain : le juge apprécie selon la théorie de la causalité adéquate (seul l'événement propre à générer le dommage selon le cours normal des choses est retenu comme cause juridique).`,
    title: "La Responsabilité Civile Extracontractuelle (Art. 1240 du Code civil)",
    summary_audio: "La responsabilité civile extracontractuelle a pour vocation première de réparer le dommage causé à autrui en rétablissant la victime dans la situation où elle se serait trouvée sans le fait dommageable. Fondée sur l'article 1240 du Code civil, sa mise en œuvre exige la réunion stricte et cumulative de trois conditions : une faute imputable, un dommage certain, direct et légitime, et un lien de causalité direct et certain entre la faute et le préjudice. Retenez bien qu'en l'absence de contrat entre la victime et l'auteur du préjudice, c'est obligatoirement le régime délictuel qui s'applique.",
    tension: "Comment assurer la juste indemnisation des victimes d'un dommage causé en dehors de tout cadre contractuel, sans paralyser l'activité humaine par une responsabilité automatique ?",
    noyau: "Principe fondamental selon lequel tout fait quelconque de l'homme, qui cause à autrui un dommage, oblige celui par la faute duquel il est arrivé à le réparer (Article 1240 C. civ.).",
    mecanisme: "Pour engager la responsabilité, 3 conditions cumulatives doivent être prouvées :\n1. Une Faute : comportement illicite, imprudence ou négligence d'une personne douée de discernement.\n2. Un Dommage : matériel, corporel ou moral ; il doit être certain, personnel, direct et légitime.\n3. Un Lien de Causalité : relation directe de cause à effet (théories de la causalité adéquate et de l'équivalence des conditions).",
    finalite: "Fonction indemnitaire et réparatrice (principe de la réparation intégrale sans enrichissement ni perte), et fonction préventive incitant à la vigilance sociale.",
    limites: "Causes d'exonération totale ou partielle de l'auteur : force majeure (imprévisible, irrésistible, extérieure), fait d'un tiers, ou faute de la victime elle-même.",
    specifique: {
      label: "Qualification juridique & syllogisme d'examen",
      items: [
        "Majeure : Citer l'article 1240 du Code civil et poser les 3 conditions cumulatives requises.",
        "Mineure : Qualifier les faits d'espèce (qualité des parties, absence de contrat, nature exacte du préjudice subi).",
        "Conclusion : Énoncer si l'auteur est responsable et les modalités de dommages-intérêts applicables."
      ]
    },
    pieges_cours: [
      {
        piege: "Invoquer la responsabilité délictuelle alors qu'un contrat liait la victime et l'auteur",
        pourquoi: "Principe de non-cumul des responsabilités : dès lors que le dommage résulte de l'inexécution d'une obligation contractuelle, seule la responsabilité contractuelle est recevable."
      },
      {
        piege: "Considérer un préjudice hypothétique ou futur incertain comme indemnisable",
        pourquoi: "La perte de chance est indemnisable si elle est réelle et sérieuse, mais un dommage purement éventuel est rejeté par les tribunaux."
      }
    ],
    pieges_hors_cours: [
      {
        piege: "Confondre responsabilité civile (réparation) et responsabilité pénale (sanction)",
        pourquoi: "La responsabilité civile vise à indemniser la victime (dommages-intérêts), tandis que la responsabilité pénale sanctionne un trouble à l'ordre public (amende, prison)."
      }
    ],
    cas_pratique: {
      enonce: "Marc fait du vélo sur un trottoir piétonnier interdit aux cycles. En consultant son smartphone, il percute Léa, une passante. Léa a le bras cassé (incapacité de 30 jours) et son ordinateur portable professionnel est brisé. Marc soutient qu'il n'a pas fait exprès et qu'un chien a aboyé au même moment. Qualifiez juridiquement les faits et déterminez si Marc doit indemniser Léa.",
      etapes: [
        {
          numero: 1,
          titre: "Étape 1 : Qualification juridique des faits et détermination du régime applicable",
          formule_ou_principe: "Régime de la responsabilité civile extracontractuelle (ex-délictuelle) selon l'article 1240 du Code civil.",
          d_ou_vient_chaque_chiffre: "Aucun contrat ne lie Marc et Léa au moment des faits : c'est un pur accident entre deux usagers de l'espace public.",
          calcul_detaille: "Absence de contrat valide -> Application stricte et exclusive de l'article 1240 C. civ. (principe de non-cumul).",
          resultat: "Régime extracontractuel de droit commun",
          interpretation_du_prof: "Le candidat doit expressément justifier pourquoi le régime délictuel s'applique (absence de lien contractuel préalable)."
        },
        {
          numero: 2,
          titre: "Étape 2 : Caractérisation de la Faute commise",
          formule_ou_principe: "La faute résulte d'un manquement à une règle légale ou d'une imprudence/négligence avérée.",
          d_ou_vient_chaque_chiffre: "Données de l'énoncé : circulation sur un trottoir réservé aux piétons (violation du Code de la route) et consultation d'un téléphone en roulant.",
          calcul_detaille: "Faute d'imprudence caractérisée + non-respect de l'interdiction de circuler sur le trottoir.",
          resultat: "Faute civile avérée et imputable à Marc",
          interpretation_du_prof: "Le fait de 'ne pas faire exprès' ne décharge pas l'auteur : l'article 1240 sanctionne la simple négligence sans intention de nuire."
        },
        {
          numero: 3,
          titre: "Étape 3 : Évaluation de la certitude et légitimité du Dommage",
          formule_ou_principe: "Le dommage réparable doit être certain, direct, personnel et porter sur un intérêt légitime.",
          d_ou_vient_chaque_chiffre: "Données médicales et matérielles : fracture du bras (30 jours d'ITT) et ordinateur détruit.",
          calcul_detaille: "Dommage corporel constaté médicalement + dommage matériel direct chiffrable.",
          resultat: "Dommages corporel et matériel certains et légitimes",
          interpretation_du_prof: "Distinguer clairement dans la copie la réparation du préjudice corporel (souffrance, ITT) et du préjudice matériel (remplacement de l'ordinateur)."
        },
        {
          numero: 4,
          titre: "Étape 4 : Démonstration du Lien de Causalité et examen des causes d'exonération",
          formule_ou_principe: "Lien direct et certain. La force majeure exige l'imprévisibilité, l'irrésistibilité et l'extériorité.",
          d_ou_vient_chaque_chiffre: "L'aboiement d'un chien invoqué par Marc.",
          calcul_detaille: "Le chien n'est ni imprévisible en ville, ni irrésistible (Marc roulait déjà illégalement sur le trottoir distrait par son écran).",
          resultat: "Rejet de la force majeure, causalité directe établie",
          interpretation_du_prof: "L'argument de Marc est inopérant. Il ne peut s'exonérer ni totalement ni partiellement."
        },
        {
          numero: 5,
          titre: "Étape 5 : Conclusion et réparation intégrale",
          formule_ou_principe: "Principe de réparation intégrale (Art. 1240 C. civ.) : rétablir la victime sans perte ni profit.",
          d_ou_vient_chaque_chiffre: "Frais médicaux, perte de revenus durant les 30 jours d'ITT et valeur à neuf ou résiduelle de l'ordinateur.",
          calcul_detaille: "Marc engage sa responsabilité pleine et entière.",
          resultat: "Indemnisation intégrale due à Léa sous forme de dommages-intérêts",
          interpretation_du_prof: "Formuler la conclusion sous forme de syllogisme abouti : Marc doit réparer l'entier dommage causé."
        }
      ],
      correction: "Syllogisme juridique complet en 5 étapes : Marc engage sa responsabilité extracontractuelle sur le fondement de l'art. 1240 C. civ. et doit indemniser Léa pour ses préjudices corporel et matériel."
    },
    questions: [
      {
        q: "Quelles sont les 3 conditions nécessaires pour caractériser un cas de force majeure exonératoire ?",
        a: "L'événement doit être imprévisible au moment du fait, irrésistible dans ses conséquences (insurmontable), et extérieur à la personne du défendeur."
      },
      {
        q: "La victime d'un accident peut-elle obtenir à la fois le remboursement de son préjudice et une somme punitive supplémentaire ?",
        a: "Non en droit français : le principe de réparation intégrale proscrit les dommages-intérêts punitifs ; l'indemnisation doit réparer 'tout le dommage, mais rien que le dommage'."
      },
      {
        q: "En quoi la faute de la victime influe-t-elle sur son indemnisation ?",
        a: "Si la faute de la victime n'est pas un cas de force majeure, elle entraîne un partage de responsabilité : l'indemnisation versée par l'auteur est alors réduite à proportion de la gravité de la faute de la victime."
      },
      {
        q: "La perte d'une chance de réussir un examen est-elle un préjudice indemnisable ?",
        a: "Oui, la Cour de cassation admet la réparation de la perte de chance si celle-ci était 'réelle et sérieuse', évaluée à une fraction du préjudice final espéré."
      },
      {
        q: "Pourquoi l'article 1240 du Code civil est-il qualifié de clause générale de responsabilité ?",
        a: "Parce qu'il ne liste pas les fautes possibles de manière limitative, mais formule un principe général applicable à tout comportement fautif ayant causé un dommage."
      }
    ],
    flashcards: [
      {
        front: "Fondement textuel de la responsabilité extracontractuelle",
        back: "Article 1240 du Code civil (anciennement Art. 1382)"
      },
      {
        front: "3 conditions cumulatives de l'Article 1240",
        back: "1. Une Faute\n2. Un Dommage (certain, direct, légitime)\n3. Un Lien de causalité direct"
      },
      {
        front: "Principe du non-cumul des responsabilités",
        back: "Interdiction d'agir sur le terrain délictuel lorsqu'un contrat valide lie les parties pour le dommage survenu."
      },
      {
        front: "3 caractères de la Force Majeure",
        back: "Imprévisible, Irrésistible, Extérieur"
      },
      {
        front: "Principe de la réparation intégrale",
        back: "Rétablir la victime dans l'état initial : réparer tout le préjudice, mais rien que le préjudice (aucun enrichissement)."
      },
      {
        front: "Différence Dommage vs Préjudice",
        back: "Le dommage est l'atteinte matérielle/physique constatée ; le préjudice est la conséquence juridique ouvrant droit à réparation."
      }
    ],
    savedImages: [
      {
        mimeType: "image/svg+xml",
        data: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='800' height='1000' viewBox='0 0 800 1000' style='background:%23FFFDF7;font-family:serif;'><rect width='100%' height='100%' fill='%23FFFDF7'/><line x1='120' y1='0' x2='120' y2='1000' stroke='%23FFCCD5' stroke-width='2'/><pattern id='grid3' width='100' height='32' patternUnits='userSpaceOnUse'><line x1='0' y1='32' x2='800' y2='32' stroke='%23E8EEF5' stroke-width='1.5'/></pattern><rect width='100%' height='100%' fill='url(%23grid3)'/><text x='140' y='70' font-size='22' font-weight='bold' fill='%238B0000'>Chapitre 4 - Responsabilit%C3%A9 Civile</text><text x='140' y='110' font-size='16' font-style='italic' fill='%23222'>Article 1240 du Code civil</text><text x='140' y='150' font-size='15' fill='%23333'>3 conditions cumulatives obligatoires :</text><text x='160' y='185' font-size='14' fill='%231B3B6F'>1. Faute (imprudence ou n%C3%A9gligence)</text><text x='160' y='220' font-size='14' fill='%231B3B6F'>2. Dommage direct, certain et l%C3%A9gitime</text><text x='160' y='255' font-size='14' fill='%231B3B6F'>3. Lien de causalit%C3%A9 certain et direct</text><rect x='135' y='295' width='480' height='90' fill='%23F0FFF0' stroke='%2390EE90'/><text x='150' y='325' font-size='14' font-weight='bold' fill='%23006400'>Principe de non-cumul :</text><text x='150' y='355' font-size='13' fill='%23333'>Si contrat existe, le r%C3%A9gime d%C3%A9lictuel est irrecevable !</text></svg>"
      }
    ],
    manque: []
  }
];
