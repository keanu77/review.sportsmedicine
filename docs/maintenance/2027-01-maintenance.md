# Review monthly maintenance — 2027-01

Checked at: 2027-01-02T00:35:13.759Z

- Upstream literature date: 2027-01-01
- Unique papers: 861
- Papers with authors: 855
- Papers missing usable identifiers: 8
- Papers missing authors: 6

## Recurring work

- Daily at 03:17 Asia/Taipei (extra attempt on day 1 at 12:17; skip once this month is synced; overdue data fails visibly from day 2 and retries daily): validate this month's upstream literature, preserve bibliography overlay, refresh newly available citations (a Europe PMC outage publishes the verified part and retries the rest next run), test and publish.
- Day 2 at 03:00 Asia/Taipei: update dependencies within declared compatible ranges, test and build, audit all dependencies including build tools, then publish allowlisted passing updates in a separate minimal job.
- Every run retains logs and artifacts in GitHub Actions, including failures.

## Follow-up priorities

- Manually resolve 8 papers without safe identifiers; title-only guesses must not be published.
- Verify missing author metadata for 6 papers from primary records.
- Review browser regression failures and dependency advisories in this run before any manual retry.
- Layout redesigns and medical conclusions require a separate scoped implementation; this schedule performs measurable maintenance.

This report contains public index statistics only. It does not access private workbench jobs, drafts, files, model credentials or analytics.

## 摘要缺件及來源核對

共 861 篇，書目已對應 861 篇，待核對 0 篇。
中文欄位有內容 828 篇。其中一般閱讀摘要 823 篇，出版通知 4 篇，引文說明 1 篇。

| 核對項目 | 本期結果 |
| --- | --- |
| 缺中文摘要 | 33 篇，具完整來源可整理 2 篇，需先處理來源 31 篇 |
| 其中僅有書信導讀 | 4 篇 |
| 站內原始摘要欄位 | 完整 257，僅節錄 567，引文說明 1，缺少 36 |
| 逐篇來源 | 768 筆，其中回溯核對 590 筆，另有上游中文 60 筆 |
| 同名文獻 | 4 組，已依識別碼分別對應 8 篇，待查 0 篇 |
| 來源不符停用 | 0 篇 |
| 優先複核 | 2 篇，其中數值差異 0 篇 |
| 出版提醒 | 使用已保存的 PubMed 快照（2027-01-01），涵蓋 845 篇，18 組關係，站內 16 篇原文受影響 |

只比對文獻識別、來源欄位與出版關係。回溯紀錄無法證明早期生成時使用的原文。未逐篇完成臨床評讀，也未逐一測試授權全文下載。

### 缺中文摘要（33 篇）

* [PMID 43242243](https://pubmed.ncbi.nlm.nih.gov/43242243/)　Ramp Lesions Increase Anterior Tibial Translation and Internal Rotation in Anterior Cruciate Ligament-Deficient Knees: A Systematic Review and Meta-analysis of Biomechanical Studie　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43230929](https://pubmed.ncbi.nlm.nih.gov/43230929/)　Low graft rerupture and revision rates at mid- to long-term follow-up after combined anterior cruciate ligament reconstruction and lateral extra-articular tenodesis in athletes: A 　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43230508](https://pubmed.ncbi.nlm.nih.gov/43230508/)　Psychological Factors and Return to Sport After Primary Anterior Cruciate Ligament Reconstruction: A Systematic Review　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43202803](https://pubmed.ncbi.nlm.nih.gov/43202803/)　Lateral extra-articular procedures are associated with lower study-defined failure rates and postoperative laxity after revision anterior cruciate ligament reconstruction: A system　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43194549](https://pubmed.ncbi.nlm.nih.gov/43194549/)　Return to Sport After Anterior Cruciate Ligament Reconstruction: Evolving Evidence on Criteria, Timing, and Risk Management　可依完整來源摘要草擬中文摘要並複核。
* [PMID 42809374](https://pubmed.ncbi.nlm.nih.gov/42809374/)　The Use of Unloader Bracing in the Management of Knee Osteoarthritis: A Modified Delphi Consensus Study　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43258085](https://pubmed.ncbi.nlm.nih.gov/43258085/)　In vivo tibiofemoral kinematics after total knee arthroplasty across implant philosophies: A systematic review of model-based radiostereometric analysis and radiographic three-dime　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43193262](https://pubmed.ncbi.nlm.nih.gov/43193262/)　Appraisal of Clinical Practice Guideline: clinical practice guideline for physical therapist management of total knee arthroplasty: revision 2026　向原刊核對完整摘要或取得授權全文。
* [PMID 43164955](https://pubmed.ncbi.nlm.nih.gov/43164955/)　Comment on: "A Systematic Review with Meta-analysis of the Association Between Changes in Muscle Strength and Clinical Outcome Changes in Patellofemoral Pain": Trial-Arm Associatio　向原刊核對完整摘要或取得授權全文。
* [PMID 43164954](https://pubmed.ncbi.nlm.nih.gov/43164954/)　Response to: Comment on "A Systematic Review with Meta-analysis of the Association Between Changes in Muscle Strength and Clinical Outcome Changes in Patellofemoral Pain"　向原刊核對完整摘要或取得授權全文。
* [PMID 43158040](https://pubmed.ncbi.nlm.nih.gov/43158040/)　Clinical and biomechanical outcomes following posterior cruciate ligament reconstruction and repair with suture tape augmentation: A systematic review and meta-analysis　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43085803](https://pubmed.ncbi.nlm.nih.gov/43085803/)　Diagnosis, outcome measures and study reporting in patellar tendinopathy: a systematic review for clinical translation　取得完整來源摘要，勿依公開節錄生成。
* [PMID 42578445](https://pubmed.ncbi.nlm.nih.gov/42578445/)　Peptide Supplements and Their Therapeutic Applications in Sports Medicine　可依完整來源摘要草擬中文摘要並複核。
* [PMID 43255817](https://pubmed.ncbi.nlm.nih.gov/43255817/)　Surgical Management of Anterior Shoulder Instability in Contact and Collision Athletes: A Scoping Review of Procedure Selection, Clinical Outcomes, and Return to Sport　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43162349](https://pubmed.ncbi.nlm.nih.gov/43162349/)　Low consistency of clinical outcome reporting in anterior shoulder instability literature: A systematic review　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43192692](https://pubmed.ncbi.nlm.nih.gov/43192692/)　Letter to the editor in response to ''Letter to the Editor: Comparison of the efficacy of hyaluronic acid vs corticosteroids, platelet-rich plasma, and physical therapy in chronic 　向原刊核對完整摘要或取得授權全文。
* [PMID 42927785](https://pubmed.ncbi.nlm.nih.gov/42927785/)　Letter to the Editor: Comparison of the Efficacy of Hyaluronic Acid Versus Corticosteroids, Platelet-Rich Plasma, and Physical Therapy in Chronic Shoulder Pain: A Systematic Review　需取得可合法閱讀的來函或回覆全文，再核對作者的具體論點。
* [PMID 42770381](https://pubmed.ncbi.nlm.nih.gov/42770381/)　Rotator Cuff Tears Part II: Subscapularis Repair, Augmentation, and Tendon Transfer-An International Expert Consensus Statement　取得完整來源摘要，勿依公開節錄生成。
* [PMID 42770373](https://pubmed.ncbi.nlm.nih.gov/42770373/)　Rotator Cuff Tears Part I: Diagnosis, Nonoperative Management, and Repair of Posterosuperior Tears-An International Expert Consensus Statement　取得完整來源摘要，勿依公開節錄生成。
* [PMID 42742935](https://pubmed.ncbi.nlm.nih.gov/42742935/)　Rotator Cuff Consensus Part III: Reverse Total Shoulder Arthroplasty, Revisions, Rehabilitation, and Follow-Up-An International Consensus Expert Statement　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43127134](https://pubmed.ncbi.nlm.nih.gov/43127134/)　Arthroscopic Assistance in the Surgical Management of Distal Radius Fractures Does Not Result in Superior Radiological and Functional Outcomes: A Systematic Review and Meta-analysi　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43183157](https://pubmed.ncbi.nlm.nih.gov/43183157/)　High Return to Sport in High-Level and Elite Athletes After Hip Arthroscopy: A Systematic Review　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43165512](https://pubmed.ncbi.nlm.nih.gov/43165512/)　Capsular Repair Improves 2-Year Activities of Daily Living After Hip Arthroscopy With Interportal Capsulotomy for Femoroacetabular Impingement: A Systematic Review and Meta-analysi　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43114955](https://pubmed.ncbi.nlm.nih.gov/43114955/)　Female-Specific Clinical Risk Factors Associated With Hip Osteoarthritis: A Systematic Review　取得完整來源摘要，勿依公開節錄生成。
* [PMID 43257050](https://pubmed.ncbi.nlm.nih.gov/43257050/)　Improved Outcomes and High Return-to-Play Rates After Combined Hip Arthroscopy and Athletic Pubalgia Surgery in Athletes: A Systematic Review　取得完整來源摘要，勿依公開節錄生成。
本節列出前 25 篇，完整清單見缺件檔。

### 有中文紀錄但僅查到引文說明（1 篇）

* [PMID 34972484](https://pubmed.ncbi.nlm.nih.gov/34972484/)　Concerns About the Methodology and Data Collection in a Systematic Review　需取得可合法閱讀的來函或回覆全文，再核對作者的具體論點。

### 已停用的來源（0 篇）


### 出版提醒（20 篇）

* [PMID 41850272](https://pubmed.ncbi.nlm.nih.gov/41850272/)　已有更正　[PMID 41911921](https://pubmed.ncbi.nlm.nih.gov/41911921/)
* [PMID 41863688](https://pubmed.ncbi.nlm.nih.gov/41863688/)　已有更正　[PMID 42283976](https://pubmed.ncbi.nlm.nih.gov/42283976/)
* [PMID 42242106](https://pubmed.ncbi.nlm.nih.gov/42242106/)　已有關切聲明　[PMID 42982707](https://pubmed.ncbi.nlm.nih.gov/42982707/)
* [PMID 42390719](https://pubmed.ncbi.nlm.nih.gov/42390719/)　已有更正　[PMID 42813523](https://pubmed.ncbi.nlm.nih.gov/42813523/)
* [PMID 41927039](https://pubmed.ncbi.nlm.nih.gov/41927039/)　更正通知　[PMID 41734815](https://pubmed.ncbi.nlm.nih.gov/41734815/)
* [PMID 35762992](https://pubmed.ncbi.nlm.nih.gov/35762992/)　已有更正　[PMID 37606686](https://pubmed.ncbi.nlm.nih.gov/37606686/)
* [PMID 30572425](https://pubmed.ncbi.nlm.nih.gov/30572425/)　已有更正　[PMID 30681629](https://pubmed.ncbi.nlm.nih.gov/30681629/)
* [PMID 42110492](https://pubmed.ncbi.nlm.nih.gov/42110492/)　已有更正　[PMID 43105051](https://pubmed.ncbi.nlm.nih.gov/43105051/)
* [PMID 29315428](https://pubmed.ncbi.nlm.nih.gov/29315428/)　已有更正　[PMID 30053234](https://pubmed.ncbi.nlm.nih.gov/30053234/)
* [PMID 42256050](https://pubmed.ncbi.nlm.nih.gov/42256050/)　已有更正　[PMID 42421824](https://pubmed.ncbi.nlm.nih.gov/42421824/)
* [PMID 41734815](https://pubmed.ncbi.nlm.nih.gov/41734815/)　已有更正　[PMID 41927039](https://pubmed.ncbi.nlm.nih.gov/41927039/)
* [PMID 41842699](https://pubmed.ncbi.nlm.nih.gov/41842699/)　已有更正　[PMID 41918154](https://pubmed.ncbi.nlm.nih.gov/41918154/)
* [PMID 41633803](https://pubmed.ncbi.nlm.nih.gov/41633803/)　已有更正　[PMID 42303293](https://pubmed.ncbi.nlm.nih.gov/42303293/)、[PMID 42580855](https://pubmed.ncbi.nlm.nih.gov/42580855/)
* [PMID 41269299](https://pubmed.ncbi.nlm.nih.gov/41269299/)　已有更正　[PMID 41343083](https://pubmed.ncbi.nlm.nih.gov/41343083/)
* [PMID 41975640](https://pubmed.ncbi.nlm.nih.gov/41975640/)　撤稿通知　[PMID 40827942](https://pubmed.ncbi.nlm.nih.gov/40827942/)
* [PMID 41918154](https://pubmed.ncbi.nlm.nih.gov/41918154/)　更正通知　[PMID 41842699](https://pubmed.ncbi.nlm.nih.gov/41842699/)
* [PMID 42188836](https://pubmed.ncbi.nlm.nih.gov/42188836/)　已有更正　[PMID 42246203](https://pubmed.ncbi.nlm.nih.gov/42246203/)
* [PMID 42333241](https://pubmed.ncbi.nlm.nih.gov/42333241/)　更正通知　[PMID 41929994](https://pubmed.ncbi.nlm.nih.gov/41929994/)
* [PMID 41929994](https://pubmed.ncbi.nlm.nih.gov/41929994/)　已有更正　[PMID 42333241](https://pubmed.ncbi.nlm.nih.gov/42333241/)
* [PMID 41002235](https://pubmed.ncbi.nlm.nih.gov/41002235/)　已有更正　[PMID 42224027](https://pubmed.ncbi.nlm.nih.gov/42224027/)

### 摘要優先複核（2 篇）

* title:managementofrotatorcuffinjuriesevidencebasedclinicalpracticeguideline　解剖名稱　rotator cuff 為旋轉肌袖，原句誤寫為肩關節韌帶。
* [PMID 40995827](https://pubmed.ncbi.nlm.nih.gov/40995827/)　結果解讀　原文分別報告兩種運動員的結果：排球員重複次數增加，足球員肌酸激酶下降。重複次數合併估計的信賴區間為 -0.05 至 1.21，與 P = 0.04 並不一致。

本次驗證附件保留完整清單與書目來源，檔名為 `2027-01-maintenance-summary-gaps.json`、`2027-01-maintenance-source-checks.json`。

## 摘要與自訂標籤疊加層

| 項目 | 狀態 | 可安全套用的唯一文獻 | 較上月 | 產生日期 |
| --- | --- | --- | --- | --- |
| 摘要 | 可讀取 | 768 / 861（89.2%） | +5.7 pp | 2027-01-01 |
| 自訂標籤 | 可讀取 | 111 / 861（12.9%） | -0.2 pp | 2026-08-28（早於本期上游資料，需確認是否補跑） |

自訂標籤只描述特定族群／主題，不以 100% 覆蓋為目標；比率不表示醫學內容已查核。產生日期是檔案日期，不代表逐篇重新驗證。

- 同名但識別碼不同的組數：4
- 因同名歧義而停用舊版摘要的文獻：0
- 已分別對應　Operative Versus Nonoperative Treatment of Medial Patellofemoral Ligament Injuries: A Systematic Review and Meta-analysis of Randomized Controlled Trials With Trial Sequential Analysis　10.1177/03635465251380278 / 10.1177/2325967126s00241
- 已分別對應　The role of artificial intelligence in orthopedic surgery: Current applications and future perspectives-A systematic review of the literature.　10.1016/j.recot.2026.02.009 / 10.1016/j.recot.2025.09.005
- 已分別對應　Indications, protocols, and interpretation of cardiovascular imaging for the evaluation and management of athletes: a clinical consensus statement of the European Association of Preventive Cardiology (EAPC) and the European Association of Cardiovascular Imaging (EACVI) of the ESC: Part 1-Exercise imaging.　10.1093/ehjci/jeag130 / 10.1093/eurjpc/zwag134
- 已分別對應　Indications, protocols, and interpretation of cardiovascular imaging for the evaluation and management of athletes: a clinical consensus statement of the European Association of Preventive Cardiology (EAPC) and the European Association of Cardiovascular Imaging (EACVI) of the European Society of Cardiology (ESC), Part 2: Cardiovascular magnetic resonance, cardiac CT, and nuclear imaging.　10.1093/eurjpc/zwag241 / 10.1093/ehjci/jeag060

<!-- overlay-health:v1 {"summaryCoverage":89.2,"tagCoverage":12.9} -->
