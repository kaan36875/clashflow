# BCF Bridge for Jira: Codegeist 2026 Uygulama Planı

> Çalışma adı: **BCF Bridge** (Marketplace'te isim çakışması var mı, Faz 7'den önce kontrol et).
> Son teslim: **22 Aralık 2026, 23:00 (TR)**. Hedef teslim tarihi: **21 Aralık**. 22 Aralık sadece yedek gün.
> Kategori: **Apps for Specialized Industries**. Hedeflenen bonuslar: **Best Agents (Rovo)**, ardından **Best Marketplace published app**.
> Bu dosya Claude Code'a verilmek üzere yazıldı. Her fazın sonunda bir "Bitti tanımı" (DoD) ve Claude Code'a yapıştırılacak bir prompt var.

---

## 0. Ürün özeti

### Problem
BIM koordinasyonunda çakışmalar ve model sorunları BCF (BIM Collaboration Format, buildingSMART'ın açık standardı) olarak dışa aktarılır. Navisworks, Solibri, BIMcollab ve Revit eklentilerinin hepsi bu formatı üretir. Ama ekibin geri kalanı (proje yöneticileri, statikçiler, şantiye) işlerini çoğu zaman Jira'da takip eder. Jira BCF'yi tanımıyor: .bcfzip dosyası issue'ya sadece sıradan bir ek olarak eklenebiliyor. Sonuç olarak koordinasyon toplantısı ekran görüntüleri, Excel ve WhatsApp üzerinden yürüyor. Hangi çakışma kimde, hangi katta, geçen haftaya göre ne değişti, kimse net bilmiyor.

### Çözüm
Jira'nın içinde çalışan bir Forge uygulaması:
1. **Import:** .bcfzip yüklenir. Her BCF topic, ekran görüntüsü, eleman GUID'leri, yorumları, durumu ve kat/disiplin bilgisiyle bir Jira issue'ya dönüşür.
2. **Revizyon senkronu:** Gelecek haftanın BCF'si yüklendiğinde mükerrer kayıt açılmaz. Uygulama yeni, değişmiş ve kapanmış topic'leri ayırır ve sadece farkları uygular.
3. **Issue paneli:** Her issue'da snapshot, kamera ve viewpoint bilgisi, etkilenen elemanlar ve BCF geçmişi görünür.
4. **Export (roundtrip):** Jira'daki durum, yorum ve atamalar, orijinal GUID'ler korunarak BCF 2.1 olarak geri dışa aktarılır. Böylece Navisworks, BIMcollab ve Revit'e geri döner. Jira'da sıfırdan açılan issue'lar da yeni topic olarak gider.
5. **Rovo agent, "BIM Coordination Assistant":** "3. kattaki MEP-yapı çakışmalarından hangileri hâlâ açık?", "Bu turda ne değişti?" gibi sorulara cevap verir. İstenince Confluence'ta koordinasyon toplantısı raporu oluşturur.
6. **Runs on Atlassian:** Uygulama dışarıya veri göndermez (egress yok). Model koordinasyon verisi Atlassian dışına çıkmaz, bu da kurumsal müşteriler için güçlü bir satış noktası. Uygunluğu Faz 7'de doğrula.

### Jüri kriterleriyle eşleşme (her biri %20)
| Kriter | Nasıl karşılanıyor |
|---|---|
| Technological Implementation | Gerçek bir dosya formatı ayrıştırma ve yazma işi, revizyon diff'i, JQL indeksleme, Rovo action'ları, Confluence entegrasyonu. "Shallow wrapper" değil. |
| Design | Atlaskit ile Jira'ya doğal görünen arayüz, import önizlemesi, ilerleme çubuğu, boş durumlar, onboarding. |
| Potential Impact | AEC sektörü, gerçek koordinasyon toplantısı akışı, açık standart (BCF), büyük firmaların zaten Jira kullanması. |
| Innovation | Jira'da BCF'yi yerel bir kavram haline getiren roundtrip ve revizyon diff'i, üstüne doğal dille koordinasyon sorgusu. |
| Presentation | 3,5 dakikalık video: problem → import → revizyon → agent → rapor → Navisworks/BIMcollab'a geri dönüş. |

---

## 1. Kapsam ve öncelikler

Öncelik sırası (zaman daralırsa alttan kes):

| # | Özellik | Durum |
|---|---|---|
| P0 | BCF 2.1 parser (client-side) + import → Jira issue'ları + snapshot eki | MVP |
| P0 | Topic GUID ↔ issue eşlemesi (mükerrer kaydı önleme) | MVP |
| P0 | Rovo agent + en az 3 okuma action'ı | MVP (bonus hedefi) |
| P0 | Örnek veri: "Load demo project" butonu ve örnek dosyalar | MVP (jüri testi için şart) |
| P1 | Issue paneli (snapshot, viewpoint özeti, componentler) | MVP |
| P1 | Revizyon senkronu (yeni / değişen / kapanan diff'i + import geçmişi) | MVP |
| P1 | Eleman indeksiyle zenginleştirme (GUID → kat/tip), kat ve disiplin alanları | MVP (agent sorguları buna dayanıyor) |
| P2 | BCF 2.1 export (roundtrip) | Güçlü artı |
| P2 | Confluence koordinasyon raporu (Rovo action + buton) | Güçlü artı |
| P2 | Proje ayarları: issue type, durum/öncelik/kullanıcı eşlemeleri | Güçlü artı |
| P3 | rovo:mcp ile action'ları tool olarak açmak | Ucuzsa yap (sadece manifest) |
| P3 | BCF 3.0 okuma | Ucuzsa yap |
| P3 | Dashboard gadget (kat × disiplin ısı haritası) | Zaman kalırsa |
| ✗ | IFC'yi Forge'da işlemek, 3D viewer | Kapsam dışı |

---

## 2. Doğrulanmış platform kısıtları (tasarım bunlara göre yapıldı)

Kaynak linkleri en altta. Claude Code: bunları değiştiren bir şey görürsen bana söyle, kendi başına mimariyi değiştirme.

- **Fonksiyon belleği:** Varsayılan 512 MB, `memoryMB` ile en fazla 1.024 MB.
- **Süre:** UI resolver'ları ve normal fonksiyonlar **25 saniye**. Async event consumer'lar **900 saniyeye** kadar uzatılabilir (`timeoutSeconds`).
- **Payload:** Backend invocation payload'ı 5 MB. Front-end `invoke` payload'ı için topluluk 500 KB bildiriyor, güvenli tarafta kalıp **≤ 400 KB** hedefle. Async event payload'ı ~200 KB.
- **Rovo action** en fazla 5 MB veri işleyebiliyor.
- **Jira entity property** değeri JSON ve en fazla **32 KB**. `jira:entityProperty` modülleri toplam en fazla ~30 indekslenmiş değer tanımlayabiliyor. Daha fazlası için `jira:entityPropertySet` var.
- **Custom UI iframe'i `allow-downloads` içeriyor**, yani client-side oluşturulan Blob indirilebilir (export için önemli).
- **Custom UI'da `requestJira` + FormData ile binary ek yükleme** konusunda eski topluluk başlıklarında bozulma (encoding) şikayetleri var → **Faz 0'da spike ile doğrula.**
- **Custom UI'da Jira ek resimlerini göstermek:** `api.media.atlassian.com` CSP'ye takılabiliyor → blob URL ya da küçük thumbnail ile çöz (Spike C).
- **Rovo, ücretsiz developer sitesinde çıkmayabilir.** Codegeist katılımcıları bunu raporlamış. Çözüm: `forge site provision` ile **Rovo içeren demo sitesi** aç (90 gün geçerli). Komutun güncel adını ve parametrelerini doğrula.
- **rovo:mcp Preview durumunda**, sitede Rovo aktif olmalı. **rovo:skill EAP'de ve sadece development ortamına deploy edilebiliyor**, bu yüzden kullanma (production'a ve Marketplace'e gidemez).
- **Jüri sitelerinde Rovo olacağı garanti değil** (açık soru). Bu yüzden uygulamanın çekirdeği Rovo olmadan da tam çalışmalı. Agent videoda net gösterilmeli.
- **Forge LLM kullanma.** Kredi verilmiyor ve gerek yok, yapay zekâ kısmını Rovo üstleniyor.

---

## 3. Mimari

```
┌──────────────────────── Jira Cloud (tarayıcı) ───────────────────────────┐
│                                                                          │
│  Project Page (Custom UI, React + Vite + Atlaskit)                       │
│   ├─ Import: JSZip ile .bcfzip'i TARAYICIDA aç → bcf-core parse          │
│   │          → plan (invoke planImport) → kullanıcı onayı                │
│   │          → 10'arlık parçalarla invoke applyTopics → ilerleme çubuğu  │
│   │          → snapshot/.bcfv'leri issue'ya ek olarak yükle              │
│   ├─ Overview: kat × disiplin matrisi, son import özeti                  │
│   ├─ History: import turları ve diff'leri                                │
│   └─ Export: invoke getExportData → ekleri çek → bcf-core write → Blob ↓ │
│                                                                          │
│  Issue Panel (Custom UI): snapshot, viewpoint özeti, componentler, geçmiş│
│  Project Settings Page (Custom UI): eşlemeler                            │
└──────────────┬───────────────────────────────────────────────────────────┘
               │ @forge/bridge invoke / requestJira
┌──────────────▼──────────────── Forge backend (Node) ─────────────────────┐
│  resolver fonksiyonu: planImport, applyTopics, getIssueBcf,              │
│                       getExportData, getOverview, settings CRUD          │
│  actions fonksiyonu (Rovo): search, context, summary, report, compare    │
│  lib: jira client (retry/backoff), mapping, ADF builder, confluence      │
│  storage: Forge KVS (eşleme, import geçmişi, ayarlar, thumbnail yedeği)  │
└──────────────┬──────────────────────────────────────┬────────────────────┘
               │ asApp/asUser requestJira             │ requestConfluence
         Jira REST v3 + issue properties (JQL index)   Confluence REST v2
```

**Temel karar: BCF'yi sunucuda değil, tarayıcıda ayrıştır.**
- Forge'un 25 saniye, 512 MB ve payload limitlerine hiç takılmaz. Büyük .bcfzip dosyaları sorun olmaz.
- Backend'e sadece küçük JSON parçaları gider.
- `bcf-core` saf TypeScript olur: hem tarayıcıda hem testlerde çalışır.

---

## 4. Veri modeli

### 4.1 BCF → Jira alan eşlemesi

| BCF (markup.bcf) | Jira | Not |
|---|---|---|
| Topic@Guid | issue property `bcf.topicGuid` + KVS eşlemesi | Mükerrer kaydı önleyen anahtar |
| Title | summary | 255 karakterde kes |
| Description | description (ADF) | Boşsa "Imported from BCF" ve kaynak dosya adı |
| TopicType (Clash/Issue/Request/Remark…) | label `bcf-type-<slug>` + property `bcf.topicType` | Issue type ayarlardan seçilir (varsayılan Task) |
| TopicStatus | Jira durumu (transition ile) | Eşleme ayarlardan: Open→To Do, Active→In Progress, Resolved/Closed→Done |
| Priority | priority | Eşleme tablosu, bulunamazsa varsayılan |
| Labels | labels | Boşlukları `-` yap, küçük harfe çevir, `bcf-` öneki opsiyonel |
| AssignedTo (e-posta) | assignee | Kullanıcıyı e-postayla ara. Gizlilik nedeniyle bulunamazsa ayarlardaki e-posta→kullanıcı tablosuna bak. Yine bulunamazsa atanmamış bırak ve import raporuna yaz |
| DueDate | duedate | |
| CreationAuthor / CreationDate / ModifiedDate | property `bcf.author`, `bcf.created`, `bcf.modified` | Diff için `modified` kritik |
| Comment[] | Jira yorumları | Başlık: "💬 <yazar>, <tarih> (BCF)". Comment GUID'i yorum property'sinde tutulur, tekrar import'ta mükerrer yorum açılmaz |
| Viewpoints (.bcfv) | ek olarak `bcf-viewpoint-<guid>.bcfv` + property'de özet | Kamera tipi, component sayısı, ilk 50 GUID |
| Snapshot (.png) | ek olarak `bcf-snapshot-<guid>.png` | Faz 0 spike sonucuna göre yükleme yöntemi |
| Header/File (IfcProject, dosya adı) | property `bcf.sourceFile` | |
| (zenginleştirme) Components → eleman indeksi | property `bcf.storey`, `bcf.discipline`, `bcf.ifcTypes[]` | Bölüm 4.4 |

### 4.2 Issue property şeması (`bcf`, ≤ 32 KB)

```ts
interface BcfIssueProperty {
  schema: 1;
  topicGuid: string;          // indeksli (string)  alias: bcfTopicGuid
  topicType?: string;         // indeksli (string)  alias: bcfTopicType
  bcfStatus?: string;         // indeksli (string)  alias: bcfStatus
  storey?: string;            // indeksli (string)  alias: bcfStorey
  discipline?: string;        // indeksli (string)  alias: bcfDiscipline
  sourceFile?: string;        // indeksli (string)  alias: bcfSource
  lastImportId: string;       // indeksli (string)  alias: bcfImport
  componentCount: number;     // indeksli (number)  alias: bcfComponents
  modified?: string;          // indeksli (date)    alias: bcfModified
  author?: string;
  created?: string;
  ifcTypes?: string[];        // ör. ["IfcColumn","IfcDuctSegment"]
  viewpoints: Array<{
    guid: string;
    snapshotAttachmentId?: string;
    bcfvAttachmentId?: string;
    camera?: { type: 'perspective' | 'orthogonal'; viewPoint: [number,number,number]; direction: [number,number,number]; up: [number,number,number]; fov?: number; viewToWorldScale?: number };
    componentsSample: string[]; // en fazla 50 IfcGuid
  }>;
  history: Array<{ importId: string; at: string; change: 'created'|'updated'|'status'|'comments'|'closed'; detail?: string }>; // son 20 kayıt
  origin: 'bcf' | 'jira';     // Jira'da açılıp export'ta topic'e dönüşenler 'jira'
}
```
> Boyut kontrolü: Yazmadan önce `JSON.stringify` uzunluğunu ölç. 30 KB'ı geçerse önce `componentsSample`'ı, sonra `history`'yi kırp.

### 4.3 Forge KVS anahtarları

| Anahtar | Değer |
|---|---|
| `map:{projectId}:{topicGuid}` | `{ issueKey, issueId }`: JQL indeks gecikmesine karşı asıl kaynak |
| `import:{projectId}:{importId}` | `{ at, fileName, bcfVersion, counts:{new,updated,unchanged,closed,failed}, failures:[…] }` |
| `imports:{projectId}` | Son 50 importId'nin listesi |
| `settings:{projectId}` | `{ issueTypeId, statusMap, priorityMap, userMap, labelPrefix, storeyRules, disciplineRules }` |
| `elementIndex:{projectId}:{chunk}` | Eleman indeksi parçaları (Bölüm 4.4). Değer limitine göre parçala, limiti doğrula |
| `thumb:{issueId}:{vpGuid}` | (Yedek plan) ≤ 30 KB base64 JPEG thumbnail |

### 4.4 Kat ve disiplin zenginleştirmesi (agent sorguları için şart)
BCF'nin içinde eleman tipi ve kat bilgisi genelde **yok**, sadece IfcGuid var. Üç kaynak, öncelik sırasıyla:
1. **Eleman indeksi (önerilen):** `tools/ifc-index.py` (ifcopenshell) IFC'den küçük bir JSON üretir: `{ "<IfcGuid>": { "t": "IfcColumn", "s": "Level 3", "n": "K12" } }`. Kullanıcı bunu import ekranında BCF'nin yanına opsiyonel olarak yükler. 300 MB'lık IFC'yi kullanıcı kendi makinesinde işler, Forge'a sadece birkaç MB'lık indeks gider.
2. **Kural tabanlı:** Ayarlarda regex kuralları, ör. başlık ya da label `L03|Kat 3|Level 3` → "Level 3", label `MEP|HVAC` → "MEP".
3. **BCF'nin kendisi:** Varsa Labels, TopicType ve Stage.

Disiplin, componentlerin IFC tiplerinden türetilir: `IfcColumn/IfcBeam/IfcSlab/IfcReinforcingBar` → Structural, `IfcDuct*/IfcPipe*/IfcFlowTerminal` → MEP, `IfcWall/IfcDoor/IfcWindow` → Architectural. Çakışmada iki disiplin varsa "Structural × MEP" yaz.

---

## 5. Repo yapısı

```
bcf-bridge/
├─ CLAUDE.md                      # Claude Code kuralları (Bölüm 12)
├─ IMPLEMENTATION_PLAN.md         # bu dosya
├─ manifest.yml
├─ package.json                   # backend bağımlılıkları + script'ler
├─ tsconfig.json
├─ src/                           # Forge backend
│  ├─ index.ts                    # export { resolver, actions }
│  ├─ resolvers/                  # projectPage.ts, issuePanel.ts, settings.ts
│  ├─ actions/                    # Rovo: router.ts + her action ayrı dosya
│  ├─ jira/                       # client.ts (retry/backoff/429), issues.ts, bulk.ts,
│  │                              # transitions.ts, users.ts, properties.ts, comments.ts, jql.ts
│  ├─ confluence/                 # report.ts (storage format builder)
│  ├─ domain/                     # mapping.ts, diff.ts, adf.ts, enrich.ts
│  └─ storage/                    # kvs.ts (tipli anahtar yardımcıları)
├─ shared/
│  └─ bcf-core/                   # saf TS: types.ts, read.ts, write.ts, version.ts,
│                                 # xml.ts, guards.ts (zod), index.ts
├─ static/
│  ├─ project-page/               # Vite + React + TS + Atlaskit
│  ├─ issue-panel/
│  └─ settings/
├─ fixtures/bcf/                  # test dosyaları (Bölüm 9)
├─ tools/
│  ├─ make-demo-bcf.ts            # sentetik demo BCF üretici
│  └─ ifc-index.py                # IFC → eleman indeksi JSON
├─ demo/                          # jüriye verilecek örnek dosyalar
└─ docs/                          # devpost.md, video-script.md, privacy.md, eula.md
```
> `shared/bcf-core`'u workspace paketi yapma. Static uygulamalar Vite alias'ıyla, backend relative path ile import etsin. Forge bundler'ıyla workspace sorunlarına girmeyelim.

---

## 6. Manifest taslağı

> **Claude Code:** Bu bir taslak. Her modülün güncel şemasını Forge dokümanından ya da Forge MCP server'dan doğrula ve `forge lint` temiz geçmeden deploy etme. Runtime adı, scope adları, `actionVerb`, `prompt` için resource referansı ve `projectPage` modülünün güncelliği kontrol edilecek.

```yaml
app:
  id: ari:cloud:ecosystem::app/<forge-create-üretecek>
  runtime:
    name: nodejs22.x            # DOĞRULA: CLI'ın önerdiği en güncel
    memoryMB: 512

modules:
  jira:projectPage:
    - key: bcf-project-page
      title: BCF Coordination
      resource: project-page
      resolver: { function: resolver }
      render: default
  jira:issuePanel:
    - key: bcf-issue-panel
      title: BCF Topic
      icon: resource:project-page;assets/bcf-icon.svg
      resource: issue-panel
      resolver: { function: resolver }
  jira:projectSettingsPage:
    - key: bcf-settings
      title: BCF Bridge settings
      resource: settings
      resolver: { function: resolver }

  jira:entityProperty:
    - key: bcf-index
      entityType: issue
      propertyKey: bcf
      values:
        - { path: topicGuid,      type: string, searchAlias: bcfTopicGuid }
        - { path: topicType,      type: string, searchAlias: bcfTopicType }
        - { path: bcfStatus,      type: string, searchAlias: bcfStatus }
        - { path: storey,         type: string, searchAlias: bcfStorey }
        - { path: discipline,     type: string, searchAlias: bcfDiscipline }
        - { path: sourceFile,     type: string, searchAlias: bcfSource }
        - { path: lastImportId,   type: string, searchAlias: bcfImport }
        - { path: componentCount, type: number, searchAlias: bcfComponents }
        - { path: modified,       type: date,   searchAlias: bcfModified }

  rovo:agent:
    - key: coordination-agent
      name: BIM Coordination Assistant   # ≤ 30 karakter
      description: Answers questions about BIM coordination issues (BCF clashes) tracked in Jira and writes coordination meeting reports.
      prompt: resource:agent;prompt.md    # DOĞRULA; olmazsa satır içi prompt
      conversationStarters:
        - Which clashes on Level 3 are still open?
        - What changed since the last coordination round?
        - Write this week's coordination meeting report
      actions:
        - search-bcf-issues
        - get-bcf-issue-context
        - summarize-coordination-status
        - compare-coordination-rounds
        - create-coordination-report

  action:
    - key: search-bcf-issues
      name: Search BCF issues
      function: actions
      actionVerb: GET
      description: Finds Jira issues imported from BCF, filtered by storey, discipline, status, topic type, assignee or date.
      inputs:
        projectKey: { title: Project key, type: string, required: false, description: Jira project key. Defaults to the current project. }
        storey:     { title: Storey, type: string, required: false, description: Building storey/level name, e.g. "Level 3". }
        discipline: { title: Discipline, type: string, required: false, description: e.g. Structural, MEP, Architectural, "Structural × MEP". }
        status:     { title: Status, type: string, required: false, description: open, in progress, done }
        topicType:  { title: Topic type, type: string, required: false, description: Clash, Issue, Request, Remark }
        assignee:   { title: Assignee, type: string, required: false, description: Display name or email. }
        since:      { title: Since, type: string, required: false, description: ISO date; only issues created/updated after it. }
        limit:      { title: Limit, type: integer, required: false, description: Max results, default 20. }
    - key: get-bcf-issue-context
      name: Get BCF issue context
      function: actions
      actionVerb: GET
      description: Returns full BCF context for one issue: storey, elements, viewpoint, comments and revision history.
      inputs:
        issueKey: { title: Issue key, type: string, required: true, description: e.g. HVMC-42 }
    - key: summarize-coordination-status
      name: Summarize coordination status
      function: actions
      actionVerb: GET
      description: Counts BCF issues by storey and discipline, open vs resolved, overdue, and new since a date.
      inputs:
        projectKey: { title: Project key, type: string, required: false, description: Defaults to current project. }
        since:      { title: Since, type: string, required: false, description: ISO date. }
    - key: compare-coordination-rounds
      name: Compare coordination rounds
      function: actions
      actionVerb: GET
      description: Explains what changed between two BCF imports (new, updated, closed topics).
      inputs:
        projectKey: { title: Project key, type: string, required: false, description: Defaults to current project. }
        importId:   { title: Import id, type: string, required: false, description: Defaults to the latest import. }
    - key: create-coordination-report
      name: Create coordination report
      function: actions
      actionVerb: CREATE
      description: Creates a Confluence page summarising the current coordination status with a live Jira issue list.
      inputs:
        projectKey: { title: Project key, type: string, required: false, description: Defaults to current project. }
        spaceKey:   { title: Confluence space key, type: string, required: true, description: Space to create the page in. }
        title:      { title: Page title, type: string, required: false, description: Defaults to "Coordination meeting – <date>". }

  # P3: Production'a deploy edilebiliyorsa aç (Preview durumunu kontrol et)
  rovo:mcp:
    - key: bcf-mcp
      name: BCF coordination tools
      tools:
        - search-bcf-issues
        - get-bcf-issue-context
        - summarize-coordination-status

  function:
    - key: resolver
      handler: index.resolver
    - key: actions
      handler: index.actions

resources:
  - key: project-page
    path: static/project-page/dist
  - key: issue-panel
    path: static/issue-panel/dist
  - key: settings
    path: static/settings/dist
  - key: agent
    path: agent

permissions:
  scopes:                       # DOĞRULA: forge lint eksik scope'ları söyler
    - read:jira-work
    - write:jira-work
    - read:jira-user
    - storage:app
    - read:confluence-space.summary   # ya da granular eşdeğeri
    - write:confluence-content        # ya da write:page:confluence
  content:
    styles:
      - unsafe-inline            # Atlaskit/emotion gerektirirse
```

---

## 7. Fazlar

> Varsayım: Günde 3–4 saat (Revit işiyle birlikte). Her fazın sonunda `forge deploy` → demo sitesinde elle test → commit.

### FAZ 0: Kurulum ve risk spike'ları (28–29 Kasım, Cmt–Paz)
**Amaç:** Planı bozabilecek her şeyi ilk iki günde öğrenmek.

Görevler:
1. Atlassian developer hesabı aç, Devpost'ta hackathon'a katıl.
2. `npm i -g @forge/cli@latest` → `forge login`.
3. **Rovo içeren bir demo sitesi aç** (`forge site provision`, güncel kullanımı doğrula). Jira ve Confluence'ın orada olduğunu, Rovo Chat'in göründüğünü kontrol et. Ayrıca jüri senaryosunu test etmek için **Rovo'suz ikinci bir ücretsiz site** aç.
4. Claude Code'a **Forge MCP server**'ı ve Forge AI toolkit'i ekle (Bölüm 12).
5. `forge create` (Custom UI, Jira project page şablonu) → repo iskeleti (Bölüm 5) → git init.
6. **Spike A: binary ek yükleme.** Custom UI'dan 300 KB'lık bir PNG'yi `requestJira('/rest/api/3/issue/{key}/attachments')` ve FormData ile yükle (`X-Atlassian-Token: no-check`). İndirip byte byte karşılaştır.
   - Bozuksa **Yedek A2:** Görseli canvas ile ≤ 350 KB JPEG'e küçült → base64 ile `invoke` → backend `form-data` + `asUser().requestJira` ile yüklesin. Bunu da test et.
7. **Spike B: client-side ZIP ve indirme.** JSZip ile bir .bcfzip'i iframe içinde aç, içeriği listele. Sonra yeni bir zip oluşturup Blob olarak indir (`allow-downloads` var olmalı).
8. **Spike C: ek görselini göstermek.** Issue panelinde bir ekin içeriğini `requestJira('/rest/api/3/attachment/content/{id}')` → blob → objectURL ile `<img>`'de göster.
   - Olmazsa **Yedek C2:** Import sırasında üretilen ≤ 30 KB thumbnail'i KVS'ye yaz, panel oradan göstersin.
9. **Spike D: Rovo agent hello world.** `rovo:agent` + bir action'ı demo sitesinde Rovo Chat'te çalıştır. Ayrıca `rovo:mcp` modülünü production ortamına deploy etmeyi dene: `forge deploy -e production` hata veriyor mu, not et.
10. Örnek BCF dosyaları topla (Bölüm 9).

**DoD:** 4 spike'ın sonucu `docs/spikes.md`'ye yazıldı. Hangi yolun (asıl ya da yedek) seçildiği belli. Boş uygulama demo sitesinde project page olarak açılıyor.

**Claude Code prompt'u:**
> IMPLEMENTATION_PLAN.md'nin Faz 0'ını uygula. Repo iskeletini Bölüm 5'e göre kur. Custom UI static uygulamaları Vite + React + TypeScript + Atlaskit olsun. Spike A, B, C ve D için ayrı, küçük, geçici test ekranları yaz (project page'de bir "Spikes" sekmesi), her birinin sonucunu ekranda net göster. Sonuçları docs/spikes.md'ye yazacağım. Manifest'i Bölüm 6'ya göre kur ama şimdilik sadece projectPage, issuePanel ve hello-world Rovo agent'ı aç. Her adımdan sonra `forge lint` çalıştır.

---

### FAZ 1: `bcf-core`, BCF okuma ve yazma kütüphanesi (30 Kasım – 3 Aralık)
**Amaç:** Saf, test edilmiş ve UI'dan bağımsız bir BCF kütüphanesi.

Görevler:
1. `types.ts`: `BcfArchive { version: '2.0'|'2.1'|'3.0'; project?: {id,name}; topics: BcfTopic[] }`. `BcfTopic` içinde guid, title, description, topicType, topicStatus, priority, labels[], assignedTo, dueDate, creation/modified author+date, stage, comments[], viewpoints[] (guid, bcfvFile, snapshotFile, parsed visinfo: camera, components{selection[], visibility{defaultVisibility, exceptions[]}, coloring[]}), relatedTopics[], documentReferences[].
2. `read.ts`: `readBcf(zip: ArrayBuffer | Uint8Array, opts) → { archive, warnings[] }`.
   - `bcf.version` dosyasından versiyonu tespit et. Yoksa yapıdan tahmin et.
   - Her `<guid>/markup.bcf` klasörünü bir topic olarak oku. Viewpoint ve snapshot dosya adlarını markup'tan çöz. Varsayılan adlar `viewpoint.bcfv` ve `snapshot.png`. GUID'li adlar da desteklensin.
   - XML parser olarak `fast-xml-parser` kullan (hem tarayıcıda hem Node'da çalışır). Namespace'leri ve tekil/çoğul dizi farkını normalize et.
   - **Toleranslı ol:** Eksik alan, bilinmeyen alan, tarih formatı farkları, BOM ve Türkçe karakterler hata değil warning olsun.
   - **Güvenlik:** Toplam açılmış boyutu sınırla (varsayılan 300 MB) ve dosya sayısını sınırla (varsayılan 20.000). Zip bomb'a karşı JSZip'in metadata'sından açılmış boyutu önceden kontrol et.
   - BCF 3.0: Topic içindeki Comments ve Viewpoints yapısı farklı. P3, ama tip sistemi şimdiden hazır olsun.
3. `write.ts`: `writeBcf21(archive) → Uint8Array`. `bcf.version`, `project.bcfp` ve her topic için `markup.bcf` + viewpoint + snapshot üretir. GUID'ler korunur. Element sırası **XSD'ye uygun** olmalı (BCF şemalarında `sequence` önemli).
4. `guards.ts`: zod şemaları, backend'e giden payload'ları doğrulamak için.
5. Testler (vitest): `fixtures/bcf/` içindeki her dosya için snapshot testleri. Roundtrip testi (`read → write → read` eşit mi). XSD doğrulaması: buildingSMART BCF-XML repo'sundaki 2.1 XSD'leriyle `xmllint --schema` (bir npm script ya da CI adımı).

**DoD:** Gerçek kaynaklardan (Navisworks, BIMcollab, Solibri ya da test case'ler) en az 3 farklı BCF dosyası hatasız okunuyor. Roundtrip testi geçiyor. Yazılan dosya XSD doğrulamasından geçiyor. Coverage ≥ %80.

**Claude Code prompt'u:**
> Faz 1: shared/bcf-core'u yaz. Önce types.ts, sonra read.ts, sonra write.ts. fixtures/bcf altındaki her dosya için test yaz. BCF 2.1 XSD'lerini (buildingSMART/BCF-XML, Release_2_1/Schemas) fixtures/xsd altına indir ve writeBcf21 çıktısını xmllint ile doğrulayan bir test script'i ekle. Kod saf TypeScript olmalı, Node'a özgü API kullanma (tarayıcıda da çalışacak). Belirsiz durumlarda hata atma, warnings dizisine ekle.

---

### FAZ 2: Import → Jira (3–7 Aralık)
**Amaç:** Bir .bcfzip'i yükle, önizle, onayla ve Jira'da issue'lar oluşsun.

**Akış:**
1. **Seç:** Dosya seçici ya da sürükle-bırak (.bcf/.bcfzip). Opsiyonel olarak eleman indeksi JSON'u.
2. **Ayrıştır (tarayıcıda):** `readBcf` → topic listesi + warnings.
3. **Planla:** `invoke('planImport', { projectKey, topics: [{guid, modified, title}] })`. Payload ≤ 400 KB, gerekirse parçala.
   - Backend her GUID için önce KVS eşlemesine bakar, yoksa JQL'e: `bcfTopicGuid in (...)`, 50'şerli.
   - Döner: `{ new: [...], changed: [...], unchanged: [...], missingFromFile: [...] }`. `changed` = modified tarihi ya da durumu farklı olanlar. `missingFromFile` = projede açık ama bu dosyada olmayan topic'ler, kapanmış olabilir. Kapatma kararı kullanıcıya bırakılır.
4. **Önizle:** Atlaskit DynamicTable ile tablo. Yeni / değişen / değişmeyen sekmeleri, her satırda snapshot thumbnail'i, kat ve disiplin, uyarılar. "Import et" butonu.
5. **Uygula:** Frontend 10'arlık parçalarla `invoke('applyTopics', { importId, topics: [...] })` çağırır. Her çağrı < 25 saniye sürer.
   - Yeni issue'lar için Jira bulk create kullan: `POST /rest/api/3/issue/bulk`, istek başına en fazla 50 issue. Sonra property ve yorumlar.
   - Değişenlere sadece farkları uygula: summary, description, durum transition'ı, yeni yorumlar, yeni viewpoint'ler. `history`'ye kayıt düş.
   - Her issue için KVS eşlemesini yaz.
   - Frontend ilerleme çubuğu gösterir. Parça başarısız olursa 2 kez yeniden dener, yine olmazsa raporlar.
6. **Ekleri yükle:** Snapshot'ları ve .bcfv'leri Spike A'da seçilen yöntemle yükle. Thumbnail'leri (≤ 30 KB) Yedek C2 seçildiyse KVS'ye yaz.
7. **Rapor:** Kaç yeni, güncellenmiş, atlanmış ve başarısız kayıt olduğu; kullanıcı eşlemesi bulunamayan e-postalar; "Issue'ları gör" linki (JQL: `bcfImport = "<id>"`).

**Backend detayları:**
- `jira/client.ts`: 429 ve 5xx için exponential backoff (`Retry-After`'a uy). Tüm çağrılar tipli. Kullanıcı tetikliyorsa izin kontrolü için `asUser()`, yoksa `asApp()`.
- `domain/adf.ts`: Düz metinden ADF üret (paragraflar, satır sonları, linkler).
- `domain/enrich.ts`: Componentler + eleman indeksi + kurallar → `{storey, discipline, ifcTypes}`.
- Transition: Hedef durum kategorisine göre uygun transition'ı bul. Bulamazsan durumu değiştirme, sadece raporla.
- Ayarlar yoksa makul varsayılanlar kullan (Task, varsayılan durum eşlemesi).

**Demo veri:** Project page'in boş durumunda **"Load demo project"** butonu olsun. `demo/` altındaki gömülü örnek .bcfzip'i ve eleman indeksini aynı akışla içe aktarır. Jüri hiçbir dosya aramadan 30 saniyede doluya geçmeli.

**DoD:**
- Demo dosyası (~25 topic) temiz bir projede < 60 saniyede import ediliyor.
- Aynı dosya tekrar import edilince 0 yeni, 25 değişmemiş kayıt çıkıyor.
- JQL `bcfStorey = "Level 3"` ve `bcfDiscipline ~ "MEP"` doğru sonuç veriyor. String alias'ta `~` çalışmazsa `=` kullan.
- Snapshot'lar issue'da ek olarak açılıyor.

**Claude Code prompt'u:**
> Faz 2: Import akışını Bölüm 7/Faz 2'ye göre uygula. Backend'de planImport ve applyTopics resolver'larını, jira/client.ts'yi (retry/backoff) ve domain/mapping.ts'yi yaz. Bölüm 4'teki eşleme tablosuna ve property şemasına birebir uy. Spike A sonucu docs/spikes.md'de, ona göre ek yükleme yöntemini seç. Frontend'de Atlaskit ile 4 adımlı bir sihirbaz yap: Seç → Önizle → Import → Rapor. Mapping ve diff için unit testler yaz (Jira API'sini mockla). tools/make-demo-bcf.ts ile demo/ altında 25 topic'lik gerçekçi bir sentetik BCF üret: 5 kat, Structural×MEP ağırlıklı çakışmalar, birkaç yorum, farklı durumlar.

---

### FAZ 3: Revizyon senkronu + issue paneli + import geçmişi (8–10 Aralık)
**Amaç:** "Geçen haftadan bu yana ne değişti?" sorusunu cevaplayabilmek. Bu, ürünün asıl hikâyesi.

Görevler:
1. **Diff mantığını sağlamlaştır:**
   - Alan bazında karşılaştır: title, description, status, priority, assignee, due, labels, yeni yorumlar (comment GUID'ine göre), yeni viewpoint'ler.
   - **Çakışma kuralı:** Jira'da son importtan sonra elle değiştirilmiş bir alan varsa BCF'deki değer onun üstüne yazılmaz. Önizlemede "çakışma" olarak gösterilir ve kullanıcı seçer. Basit kural: Jira'nın `updated` zamanı > property'deki `lastSyncedAt` ise o alan çakışmalı.
   - `missingFromFile`: Kullanıcı isterse "kapat" ya da "olduğu gibi bırak". Varsayılan: bırak.
2. **İkinci demo turu:** `demo/round-2.bcfzip`. Round 1'e göre 6 topic resolved, 4 yeni, 3 yeni yorumlu. Video için şart.
3. **Issue paneli:**
   - Üstte büyük snapshot. Birden fazla viewpoint varsa küçük resim şeridi.
   - Lozenge'lerle bilgi satırı: TopicType, BCF durumu, kat, disiplin, kaynak dosya.
   - "Elements": IFC tip dağılımı (ör. 3 × IfcColumn, 2 × IfcDuctSegment), GUID listesi kopyalanabilir.
   - "Camera": viewpoint özeti ve "Copy viewpoint" (.bcfv indir).
   - "Revision history": `history` zaman çizelgesi.
   - BCF olmayan issue'da: "Bu issue BCF'den gelmedi. Export'ta yeni topic olarak gidecek." notu.
4. **Overview sekmesi:**
   - Kartlar: Açık, bu tur yeni, bu tur kapanan, gecikmiş.
   - Kat × disiplin matrisi (ısı haritası tablosu). Her hücreye tıklayınca JQL ile Jira'da filtrelenmiş liste açılır.
5. **History sekmesi:** Import turları listesi. Her birinin sayıları, tıklanınca diff detayı.

**DoD:** Round 1 → Round 2 akışı videoda gösterilecek kadar temiz çalışıyor. Paneldeki snapshot Rovo'suz sitede de görünüyor.

---

### FAZ 4: Export, BCF 2.1 roundtrip (11–12 Aralık)
**Amaç:** Jira'daki koordinasyon kararları modelleme araçlarına geri dönsün.

Görevler:
1. Export ekranı. Kapsam seçimi: "Tüm BCF issue'ları", "Sadece açık olanlar", "Son importtan beri değişenler" ya da serbest JQL.
2. `invoke('getExportData', { jql, startAt })` sayfalı çalışır ve topic verisi döner: Jira durumu BCF durumuna ters eşlenir, assignee e-postası, yorumlar, viewpoint ek ID'leri.
   - Jira'da açılmış (BCF olmayan) issue'lar için yeni bir topic GUID'i üret ve property'ye `origin:'jira'` ile geri yaz. Bir sonraki import'ta mükerrer kayıt açılmaz.
3. Frontend ekleri Spike C yöntemiyle çeker (snapshot + .bcfv) → `writeBcf21` → Blob → `coordination-<proje>-<tarih>.bcfzip` olarak indirilir.
4. Jira yorumları BCF comment olarak yazılır, GUID'leri korunur ve yorum property'sinde tutulur. Viewpoint'i olmayan topic geçerlidir.
5. Elle test: Çıktıyı ücretsiz bir BCF viewer'da aç (ör. BIMcollab Zoom ya da Navisworks/Revit'teki BCF eklentisi), durumların ve yorumların göründüğünü ekran kaydıyla belgele.

**DoD:** Export → BCF viewer'da açılıyor → aynı dosya tekrar import edilince 0 değişiklik çıkıyor (idempotent roundtrip). Çıktı XSD doğrulamasından geçiyor.

---

### FAZ 5: Rovo agent, action'lar ve Confluence raporu (13–16 Aralık)
**Amaç:** Best Agents bonusu ve videodaki "vay be" anı.

Görevler:
1. `src/actions/router.ts`: Tek handler, action key'ine göre yönlendirir (manifest boyutu için önerilen desen). Projenin bağlamını (context) agent'ın çağrıldığı yerden al. Yoksa `projectKey` input'unu kullan. O da yoksa son kullanılan BCF projesini KVS'den al.
2. Action'lar. Hepsi **kısa, yapılandırılmış ve issue key içeren** metin döner (Rovo bunu kullanıcıya özetler):
   - `search-bcf-issues`: Input'lardan JQL kur (alias'larla). En fazla `limit` sonuç: `KEY | summary | storey | discipline | status | assignee | age`.
   - `get-bcf-issue-context`: Property + son 5 yorum + history + element tip dağılımı.
   - `summarize-coordination-status`: Kat × disiplin sayıları, açık ve kapalı, gecikmiş, `since`'ten beri yeni olanlar.
   - `compare-coordination-rounds`: KVS'deki import kaydından yeni, güncellenmiş ve kapanan listeleri.
   - `create-coordination-report`: Confluence v2 API ile sayfa oluşturur (storage format).
     - Bölümler: Özet sayılar, kat × disiplin tablosu, bu tur yeni olanlar, kapananlar, gecikmiş kritikler.
     - Altta **Jira Issues makrosu** (`<ac:structured-macro ac:name="jira">` + `jqlQuery`), sayfada canlı liste kalsın.
     - Sayfa URL'sini döner.
3. **Agent prompt'u** (`agent/prompt.md`):
   - Rol: BIM koordinasyon asistanı. BCF, clash ve storey kavramlarını bilir.
   - Kurallar: **Asla issue uydurma, her iddiayı action sonucuna dayandır, her maddede issue key ver.** Kat adlarını kullanıcıdan esnek al ("3. kat", "L03" ve "Level 3" aynı şey; normalize etmek için önce `summarize-coordination-status` ile mevcut kat adlarını öğren). Rapor oluşturmadan önce space key'i sor.
   - Ton: Kısa, toplantıya hazır, madde madde.
   - Prompt Türkçe soruları da anlasın ama cevap kullanıcının dilinde olsun.
4. Project page'e de bir **"Generate coordination report"** butonu koy. Aynı backend fonksiyonunu çağırır, böylece Rovo'suz jüri sitesinde de rapor özelliği test edilebilir.
5. (P3) `rovo:mcp`: Spike D'de production deploy çalıştıysa üç okuma action'ını tool olarak aç. Rovo Studio'da özel bir agent'a ekleyip ekran görüntüsü al.
6. Test senaryoları (Rovo Chat'te elle çalıştır, cevapları `docs/agent-tests.md`'ye yaz):
   - "Which clashes on Level 3 are still open?"
   - "3. kattaki yapı-MEP çakışmalarından kimin üstünde kaç tane var?"
   - "What changed since the last coordination round?"
   - "Tell me everything about HVMC-12"
   - "Create this week's coordination report in space COORD"
   - Olmayan kat sorusu: uydurmamalı.

**DoD:** 6 senaryonun 6'sı doğru ve uydurmasız cevaplanıyor. Rapor sayfası Confluence'ta düzgün görünüyor.

---

### FAZ 6: UX cilası, ayarlar, onboarding (16–18 Aralık)
**Amaç:** Design (%20) puanı. "Teknik proof of concept değil, bütünlüklü ürün" izlenimi.

Görevler:
1. **Settings sayfası:** Issue type seçimi; BCF durumu ↔ Jira durumu eşleme tablosu; öncelik eşlemesi; e-posta → kullanıcı eşlemesi; kat ve disiplin regex kuralları (canlı önizlemeli).
2. **Onboarding:** İlk açılışta 3 adımlı boş durum: "BCF nedir" (1 cümle), "Demo projeyi yükle", "Kendi dosyanı import et". Nerede BCF export edileceğine dair kısa ipuçları (Navisworks, BIMcollab, Solibri).
3. Atlaskit tutarlılığı: `@atlaskit/tokens` ile açık ve koyu tema uyumu, spacing, Lozenge renkleri, SectionMessage ile hata ve uyarılar, yükleme iskeletleri.
4. Hata durumları: Bozuk zip, BCF olmayan zip, çok büyük dosya, izin yok, rate limit. Hepsi insan diliyle anlatılsın.
5. Erişilebilirlik: Klavye ile kullanım, alt metinler, kontrast.
6. Performans: 200 topic'lik sentetik bir dosyayla import'u test et, süreyi ölç.

**DoD:** Rovo'suz temiz bir sitede, hiç yardım almadan bir kişi demo → import → panel → export akışını 5 dakikada bitiriyor. Partner'ına ya da bir arkadaşına denet.

---

### FAZ 7: Production, dağıtım, Marketplace (19 Aralık)
1. `forge deploy -e production` → `forge install -e production` ile ikinci (temiz) siteye kur → tüm akışı orada tekrar çalıştır.
2. Developer Console → Distribution → **sharing'i aç → installation link'i al.** Gizli pencerede, başka bir hesapla test et.
3. **Marketplace başvurusu** (bonus için başvuru ticket'ı yeterli):
   - Partner (vendor) profili.
   - Listing: isim, logo (SVG/PNG), 3 vurgu, 5 ekran görüntüsü, açıklama.
   - Privacy policy ve EULA URL'leri: `docs/privacy.md` ve `docs/eula.md`'yi kendi sitende yayınla.
   - Destek iletişim bilgisi. Uygulama ücretsiz.
   - "Runs on Atlassian" uygunluğu: egress yok, uygunsa işaretle.
   - Başvuru ticket linkini kaydet.
4. Devpost için test talimatları (`docs/testing.md`): Kurulum linki → projeye git → "BCF Coordination" sekmesi → "Load demo project" → round 2'yi import et → bir issue aç → export → (Rovo varsa) agent'a sor.

**DoD:** Kurulum linki temiz sitede çalışıyor. Marketplace ticket'ı açıldı.

---

### FAZ 8: Video ve Devpost (20–21 Aralık)
**Video (hedef 3:30, sınır < 5:00, YouTube'da public, telif müziği yok):**
| Süre | Sahne |
|---|---|
| 0:00–0:30 | Problem: Koordinasyon toplantısı ekran görüntüleri, Excel ve "bu çakışma kimde?" sorusu. BCF açık standart ama Jira onu tanımıyor. |
| 0:30–1:15 | Load demo / import: önizleme, kat ve disiplin zenginleştirmesi, ilerleme çubuğu, board'da kartlar. |
| 1:15–1:45 | Issue paneli: snapshot, elemanlar, kamera, geçmiş. |
| 1:45–2:20 | Bir hafta sonra: round 2 import'u, "6 kapandı, 4 yeni" diff'i, History sekmesi. |
| 2:20–3:00 | Rovo: Level 3 sorusu, "ne değişti?", Confluence raporu oluşturma → sayfa açılıyor. |
| 3:00–3:20 | Export → BCF viewer'da durumlar ve yorumlar → roundtrip. |
| 3:20–3:30 | Mimari (client-side parse, egress yok), kapanış. |

**Devpost metni** (`docs/devpost.md`): Inspiration (inşaat mühendisi + Revit donatı modelleme ekibi deneyimi, gerçek isim ve proje verisi yok) · What it does · How we built it (Forge modülleri listesi + teknoloji gereksinimini nasıl karşıladığı) · Challenges (Forge limitleri → client-side parse; JQL indeks gecikmesi → KVS eşlemesi) · Accomplishments · What's next (BCF API ile canlı senkron, IFC viewer). Kategori: **Specialized Industries**. Bonuslar: **Best Agents**, **Marketplace** (+ MCP, uygunsa).

**Teslim: 21 Aralık.** 22 Aralık sadece acil düzeltme için.

---

## 8. Takvim özeti

| Tarih | Faz | Kesme noktası |
|---|---|---|
| 28–29 Kas | 0: Kurulum + spike'lar | Spike'lar belgelendi |
| 30 Kas – 3 Ara | 1: bcf-core | Roundtrip testi geçiyor |
| 3–7 Ara | 2: Import | Demo import ve tekrar import çalışıyor |
| 8–10 Ara | 3: Senkron + panel | Round 1→2 akışı temiz |
| 11–12 Ara | 4: Export | İdempotent roundtrip |
| 13–16 Ara | 5: Rovo + rapor | 6/6 agent senaryosu |
| 16–18 Ara | 6: UX | Yardımsız kullanıcı testi |
| 19 Ara | 7: Prod + Marketplace | Kurulum linki + ticket |
| 20–21 Ara | 8: Video + Devpost | **Teslim edildi** |

**Gecikme olursa kesme sırası:** Dashboard → MCP → BCF 3.0 → Settings'teki regex önizlemesi → Export (en son kesilecek, çünkü roundtrip "non-trivial" izleniminin önemli bir parçası).

---

## 9. Test verisi ve test planı

**BCF kaynakları** (lisansları kontrol et, sadece açık veya sentetik veri kullan):
- buildingSMART **BCF-XML** repo'sundaki test case'ler ve XSD'ler.
- Kendi üreteceğin dosyalar: Açık bir örnek IFC modeli → BIMcollab Zoom (ücretsiz) ya da Navisworks'te clash → BCF export.
- `tools/make-demo-bcf.ts` ile sentetik dosyalar: round-1 (25 topic), round-2 (diff senaryosu), stress (200 topic), edge (eksik snapshot, çoklu viewpoint, Türkçe karakterler, BOM, 0 topic).
- **Hiçbir müşteri projesinin verisini KULLANMA.** Ekran görüntülerinde de olmasın.

**Test katmanları:**
- Unit (vitest): bcf-core, mapping, diff, enrich, ADF, JQL builder.
- Kontrat: Jira client için kaydedilmiş örnek cevaplarla testler.
- XSD doğrulaması: export çıktısı.
- Elle E2E checklist'i (`docs/e2e.md`): demo, import, re-import, panel, export, rapor, agent, Rovo'suz site, koyu tema.

---

## 10. Risk kaydı

| Risk | Olasılık | Etki | Önlem / Yedek |
|---|---|---|---|
| Rovo developer sitesinde yok | Yüksek | Yüksek | `forge site provision` demo sitesi (Faz 0) |
| Jüri sitesinde Rovo yok | Orta | Orta | Çekirdek Rovo'suz çalışır, rapor butonu UI'da da var, agent videoda gösterilir |
| Custom UI binary upload bozuyor | Orta | Orta | Yedek A2: backend'den küçültülmüş görsel yükle |
| Ek görselleri CSP'ye takılıyor | Orta | Düşük | Yedek C2: KVS thumbnail'i |
| JQL indeks gecikmesi yüzünden mükerrer kayıt | Orta | Yüksek | KVS eşlemesi asıl kaynak, JQL ikincil |
| 429 rate limit | Orta | Orta | 10'arlık parçalar, backoff, `Retry-After` |
| Farklı araçların BCF varyantları | Yüksek | Orta | Toleranslı parser, warnings, 3 farklı kaynakla test |
| rovo:mcp production'a gitmiyor | Orta | Düşük | Atla, Best Agents'a odaklan |
| Zaman (freelance iş) | Yüksek | Yüksek | Kesme sırası (Bölüm 8), 21 Aralık hedefi |
| Gizli müşteri verisi videoda görünür | Düşük | Çok yüksek | Sadece sentetik veya açık veri |

---

## 11. Kodlama kuralları (CLAUDE.md'ye de konacak)

- TypeScript `strict`. `any` yok, gerekiyorsa `unknown` + zod.
- Backend: Dış ağ çağrısı (egress) **yok**. Sadece Jira ve Confluence API'leri.
- Her Jira çağrısı `jira/client.ts` üzerinden yapılır (retry ve tipli hata).
- Resolver'lar < 20 saniyede bitecek şekilde tasarlanır (25 saniyelik limitin altında pay bırak). Uzun işler frontend'de parçalanır.
- Property yazmadan önce boyut kontrolü (≤ 30 KB).
- Kullanıcıya görünen her metin İngilizce (jüri için). Kod yorumları İngilizce.
- `forge lint` ve `npm test` geçmeden deploy yok.
- Manifest'i şişirme: Tek resolver ve tek action handler, uzun prompt resource dosyasında.
- Secret yok (zaten gerekmiyor). `.env`'i commit etme.

---

## 12. Claude Code kurulumu ve kullanımı

1. **Forge MCP server'ı ekle.** Atlassian'ın AI development toolkit'inde, Claude Code gibi agent'lara güncel Forge dokümanı, manifest sözdizimi ve modül kataloğu veren bir MCP server var. Kurulumu dokümandaki talimatla yap (Kaynaklar bölümündeki link). Ayrıca `forge-app-review` gibi skill'leri içeren AI plugin'i var. Deploy öncesi bununla gözden geçirt.
2. Repo köküne `CLAUDE.md`: Bölüm 11'deki kurallar + "Her fazda önce IMPLEMENTATION_PLAN.md'deki ilgili bölümü oku, DoD'yi karşılamadan bitti deme, belirsiz platform davranışlarını Forge MCP ile doğrula."
3. Her faz için ayrı bir Claude Code oturumu aç ve fazın prompt'unu ver. Faz bitince commit, gerekirse tag at (`phase-2-done`).
4. Spike sonuçlarını, verilen kararları ve sapmaları `docs/decisions.md`'ye kısa kısa yazdır. Video ve Devpost metni için de malzeme olur.

---

## Kaynaklar
- Forge invocation limitleri: https://developer.atlassian.com/platform/forge/limits-invocation/
- Long-running (900 sn) fonksiyonlar: https://developer.atlassian.com/platform/forge/use-a-long-running-function
- Async events API: https://developer.atlassian.com/platform/forge/runtime-reference/async-events-api
- Custom UI iframe sandbox (allow-downloads): https://developer.atlassian.com/platform/forge/custom-ui/iframe
- Rovo agent modülü: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- Rovo action modülü: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- Rovo MCP modülü (Preview): https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
- Rovo skill modülü (EAP, sadece dev): https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/
- Jira issue analyst agent eğitimi: https://developer.atlassian.com/platform/forge/build-a-jira-issue-analyst-rovo-agent/
- Jira entity properties (32 KB, JQL indeksleme): https://developer.atlassian.com/cloud/jira/platform/jira-entity-properties
- jira:entityProperty modülü: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-entity-property/
- jira:entityPropertySet modülü: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-entity-property-set/
- Manifest boyutu önerileri: https://developer.atlassian.com/platform/forge/manifest-reference/manifest-size-best-practices/
- Forge MCP server (AI toolkit): https://developer.atlassian.com/platform/forge/ai-development-toolkit/forge-mcp/
- Forge AI plugin: https://developer.atlassian.com/platform/forge/ai-development-toolkit/forge-ai-plugin/
- Codegeist 2026: free dev sitesinde Rovo sorunu: https://community.developer.atlassian.com/t/rovo-chat-agents-not-available-on-free-developer-site-for-codegeist-2026/103526
- Codegeist 2026: jüri sitelerinde Rovo sorusu: https://community.developer.atlassian.com/t/codegeist-2026-will-judges-test-sites-have-rovo-enabled-and-is-the-forge-llm-module-available-on-them/103823
- Custom UI'dan ek yükleme (topluluk): https://community.developer.atlassian.com/t/add-attachment-in-forge-custom-ui/51243
- BCF-XML dokümantasyonu: https://github.com/BuildingSMART/BCF/blob/1d3ad49bced7f27135c5ce4ca6ac3591ad1057b8/Documentation/README.md
- BCF dosya yapısı (FME): https://docs.safe.com/fme/html/FME-Form-Documentation/FME-ReadersWriters/bcf/bcf.htm
