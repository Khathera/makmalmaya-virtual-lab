/**
 * Fixed text of the KSSM-style report for "Reactivity of Group 1 metals with water"
 * (Kimia Tingkatan 4, Bab 4 Jadual Berkala Unsur).
 * VERIFY wording and format against the KSSM Form 4 Chemistry textbook / teacher template.
 */
import type { Lang } from '../i18n/useLang'

export interface AlkaliReportText {
  title: string
  aim: [string, string]
  problem: [string, string]
  hypothesis: [string, string]
  variables: { title: string; manipulated: [string, string]; responding: [string, string]; fixed: [string, string] }
  materials: [string, string[]]
  apparatus: [string, string[]]
  procedure: [string, string[]]
  results: string
  equations: [string, string]
  discussion: [string, string[]]
  errors: string
  noErrors: string
  precautions: [string, string[]]
  conclusion: string
  conclusionOk: string
  conclusionCheck: string
  conclusionIncomplete: string
  rankingYour: string
  rankingNone: string
  empty: string
  goToLab: string
}

export const ALKALI_REPORT: Record<Lang, AlkaliReportText> = {
  en: {
    title: 'Reactivity of Group 1 Metals with Water',
    aim: ['Aim', 'To investigate the reactivity of Group 1 metals (lithium, sodium and potassium) with water.'],
    problem: ['Problem statement', 'How does the reactivity of Group 1 metals with water change going down the group?'],
    hypothesis: ['Hypothesis', 'The further down Group 1 the metal is, the more reactive it is with water.'],
    variables: {
      title: 'Variables',
      manipulated: ['Manipulated variable', 'Type of Group 1 metal (lithium, sodium, potassium)'],
      responding: ['Responding variable', 'Reactivity of the metal with water'],
      fixed: ['Fixed variables', 'Size of the metal piece, volume and temperature of water'],
    },
    materials: ['Materials', ['Lithium', 'Sodium', 'Potassium', 'Water', 'Red litmus paper', 'Filter paper']],
    apparatus: ['Apparatus', ['Water trough', 'Knife', 'Forceps', 'White tile', 'Safety screen', 'Safety goggles']],
    procedure: [
      'Procedure',
      [
        'Put on safety goggles. Fill a water trough about half full with water at room temperature.',
        'Using forceps, take a piece of lithium out of the bottle of paraffin oil and place it on a white tile.',
        'Cut a small piece of lithium (about the size of a rice grain) with a knife.',
        'Dry the oil off the piece with filter paper.',
        'Put the lithium gently into the water, behind a safety screen.',
        'Record your observations.',
        'When the reaction has stopped, test the solution with red litmus paper.',
        'Repeat steps 2 to 7 with sodium and potassium, keeping the size of the piece and the volume and temperature of the water the same.',
      ],
    ],
    results: 'Results',
    equations: [
      'Chemical equations',
      '2Li + 2H₂O → 2LiOH + H₂\n2Na + 2H₂O → 2NaOH + H₂\n2K + 2H₂O → 2KOH + H₂',
    ],
    discussion: [
      'Discussion',
      [
        'All three metals react with water to form an alkaline solution (metal hydroxide) and hydrogen gas. This is why red litmus paper turns blue.',
        'The reaction becomes more vigorous going down the group: lithium < sodium < potassium.',
        'Going down Group 1, the atomic size increases. The single valence electron is further from the nucleus, so it is attracted less strongly and is lost more easily. The metal is therefore more reactive.',
      ],
    ],
    errors: 'Mistakes made and how they affect the results',
    noErrors: 'No mistakes were detected. Well done!',
    precautions: [
      'Precautions',
      [
        'Wear safety goggles and work behind a safety screen.',
        'Always use forceps. Never touch alkali metals with bare hands.',
        'Use only a very small piece of metal.',
        'Dry the oil off the metal with filter paper before putting it into water.',
        'Keep the size of the piece and the volume and temperature of water the same for every metal (fair test).',
      ],
    ],
    conclusion: 'Conclusion',
    conclusionOk:
      'The reactivity of Group 1 metals with water increases going down the group: lithium < sodium < potassium. The hypothesis is accepted.',
    conclusionCheck:
      'The ranking you gave does not match the expected order. Check your observations again: reactivity should increase going down Group 1 (Li < Na < K).',
    conclusionIncomplete: 'Test all three metals and rank them in the Results tab to complete the conclusion.',
    rankingYour: 'Your ranking (most → least reactive):',
    rankingNone: 'Not ranked yet.',
    empty: 'You have not tested any metal yet. Do the experiment first, then come back for your report.',
    goToLab: 'Go to the alkali metals lab',
  },
  ms: {
    title: 'Kereaktifan Logam Kumpulan 1 dengan Air',
    aim: ['Tujuan', 'Untuk mengkaji kereaktifan logam Kumpulan 1 (litium, natrium dan kalium) dengan air.'],
    problem: ['Pernyataan masalah', 'Bagaimanakah kereaktifan logam Kumpulan 1 dengan air berubah apabila menuruni kumpulan?'],
    hypothesis: ['Hipotesis', 'Semakin ke bawah kedudukan logam dalam Kumpulan 1, semakin reaktif logam itu dengan air.'],
    variables: {
      title: 'Pemboleh ubah',
      manipulated: ['Pemboleh ubah dimanipulasikan', 'Jenis logam Kumpulan 1 (litium, natrium, kalium)'],
      responding: ['Pemboleh ubah bergerak balas', 'Kereaktifan logam dengan air'],
      fixed: ['Pemboleh ubah dimalarkan', 'Saiz cebisan logam, isi padu dan suhu air'],
    },
    materials: ['Bahan', ['Litium', 'Natrium', 'Kalium', 'Air', 'Kertas litmus merah', 'Kertas turas']],
    apparatus: ['Radas', ['Besen air', 'Pisau', 'Forseps', 'Jubin putih', 'Skrin keselamatan', 'Gogal keselamatan']],
    procedure: [
      'Prosedur',
      [
        'Pakai gogal keselamatan. Isi besen air kira-kira separuh penuh dengan air pada suhu bilik.',
        'Dengan menggunakan forseps, keluarkan seketul litium daripada botol minyak parafin dan letakkan di atas jubin putih.',
        'Potong secebis kecil litium (kira-kira sebesar sebutir beras) dengan pisau.',
        'Keringkan minyak pada cebisan itu dengan kertas turas.',
        'Masukkan litium perlahan-lahan ke dalam air, di belakang skrin keselamatan.',
        'Catatkan pemerhatian.',
        'Apabila tindak balas berhenti, uji larutan dengan kertas litmus merah.',
        'Ulang langkah 2 hingga 7 dengan natrium dan kalium, dengan saiz cebisan serta isi padu dan suhu air yang sama.',
      ],
    ],
    results: 'Keputusan',
    equations: [
      'Persamaan kimia',
      '2Li + 2H₂O → 2LiOH + H₂\n2Na + 2H₂O → 2NaOH + H₂\n2K + 2H₂O → 2KOH + H₂',
    ],
    discussion: [
      'Perbincangan',
      [
        'Ketiga-tiga logam bertindak balas dengan air menghasilkan larutan beralkali (hidroksida logam) dan gas hidrogen. Sebab itu kertas litmus merah bertukar biru.',
        'Tindak balas menjadi semakin cergas apabila menuruni kumpulan: litium < natrium < kalium.',
        'Apabila menuruni Kumpulan 1, saiz atom bertambah. Satu elektron valens semakin jauh dari nukleus, jadi daya tarikan semakin lemah dan elektron lebih mudah dilepaskan. Oleh itu logam menjadi lebih reaktif.',
      ],
    ],
    errors: 'Kesilapan yang dilakukan dan kesannya terhadap keputusan',
    noErrors: 'Tiada kesilapan dikesan. Syabas!',
    precautions: [
      'Langkah berjaga-jaga',
      [
        'Pakai gogal keselamatan dan bekerja di belakang skrin keselamatan.',
        'Sentiasa guna forseps. Jangan sentuh logam alkali dengan tangan.',
        'Guna cebisan logam yang sangat kecil sahaja.',
        'Keringkan minyak pada logam dengan kertas turas sebelum memasukkannya ke dalam air.',
        'Kekalkan saiz cebisan serta isi padu dan suhu air yang sama untuk setiap logam (ujian adil).',
      ],
    ],
    conclusion: 'Kesimpulan',
    conclusionOk:
      'Kereaktifan logam Kumpulan 1 dengan air bertambah apabila menuruni kumpulan: litium < natrium < kalium. Hipotesis diterima.',
    conclusionCheck:
      'Susunan anda tidak sepadan dengan susunan yang dijangka. Semak semula pemerhatian: kereaktifan sepatutnya bertambah apabila menuruni Kumpulan 1 (Li < Na < K).',
    conclusionIncomplete: 'Uji ketiga-tiga logam dan susun mengikut kereaktifan dalam tab Keputusan untuk melengkapkan kesimpulan.',
    rankingYour: 'Susunan anda (paling → paling kurang reaktif):',
    rankingNone: 'Belum disusun.',
    empty: 'Anda belum menguji sebarang logam. Jalankan eksperimen dahulu, kemudian kembali untuk laporan anda.',
    goToLab: 'Pergi ke makmal logam alkali',
  },
}
