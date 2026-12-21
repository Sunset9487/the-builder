/* =====================================================================
 * 第一個任務「認識 Blender 工作區」— 劇情與任務資料（純資料，不含邏輯）
 * ---------------------------------------------------------------------
 * units：單元清單，每個單元由 steps 依序執行。步驟欄位：
 *
 *   say    台詞（必填）。[G]、[Ctrl]+[Z] 這種寫法會顯示成按鍵圖示。
 *   who    'system'（系統，青藍）| 'protagonist'（主角）
 *   style  'monologue'：主角內心獨白（自動加上（ ））
 *   pose   主角立繪：normal | thinking | terminal | alert | back
 *   spot   以青色框標示介面區域：topbar, menus, file, workspaces, viewport,
 *          viewHeader, info, toolbar, outliner, properties, mode, selectModes,
 *          shading, xray, overlays, nav（右側按鈕）, navball（右上角座標軸球）, timeline, status, add（Add 選單）, op（新增後的設定面板）
 *   setup  執行前重設練習場景：'fresh'（全部）| 'scene'（物件與視角）| 'propTarget'（擺道具）
 *          | 'shelf'（空場景，新增的模型會收到後排）| 'empty'（沒有模型）
 *          | 'edit'（方塊在編輯模式、選取頂面，單元 5 用）
 *          | 'half' 'step' 'openbox' 'block' 'order' 'ball' 'chest'（第二、三章，見 panels.js 的 SCENES）
 *   action 'deselect'：先取消所有選取（讓玩家自己點選）| 'farView'：把畫面拉得很遠 | 'paint'：幫方塊加上有顏色的材質
 *   shelve 'last'：把剛新增的模型收到後排，並標上名稱 | 'all'：補齊六種模型
 *          台詞中的 {info} 會換成該模型的用途（見 primInfo）
 *   lockAdd true：這一步不能新增或刪除模型
 *   task   任務，完成後自動進入下一步：
 *          { title, hint, items:[ 條件… ] }，條件可用：
 *            event：等待某個操作事件，where 指定欄位，min 為累積量（例如旋轉角度）
 *            state：即時狀態（見 guide.js 的 STATES），全部同時成立才算完成
 *            needs：必須先完成第幾個條件（從 0 起算）
 *            optional：選做的模型；必做項目完成後，可以按「繼續」跳過剩下的
 *            quiz：選擇題的選項，answer 為正確選項（從 0 起算），hint 為答錯時的提示
 *   單元的 allowModel：true 時才能使用擠出、內嵌、環切、倒角
 *   tab    先打開屬性編輯器的分頁：'wrench'（修改器）| 'material2'（材質）
 *   shade  先切換檢視模式：'solid' | 'material' | 'rendered'
 *   單元的 allowMod / allowMat：true 時才能使用修改器／材質
 *   單元的 allowAdd：true 時才能新增與刪除物件，避免其他單元誤刪方塊而卡住
 * ===================================================================== */
window.MISSION_WORKSPACE = {
  id: 'blender-workspace',
  saveKey: 'builder.mission.workspace.v1',
  backUrl: 'index.html#records',
  textSpeed: 26,

  names: { system: '系統', protagonist: '主角' },

  /* 介紹材質檢視時，方塊的顏色（紅、綠、藍的倍率） */
  paintColor: [0.4, 0.8, 1.35],

  /* 基本模型的用途：新增後顯示 */
  primInfo: {
    plane: '這是〔平面〕，沒有厚度，適合做地板、牆面、紙張。',
    cube: '這是〔立方體〕，適合做箱子、家具、建築。',
    sphere: '這是〔球體〕，適合做球、燈泡。',
    cylinder: '這是〔圓柱〕，適合做水桶、杯子、柱子。',
    cone: '這是〔圓錐〕，適合做交通錐、樹。',
    torus: '這是〔圓環〕，適合做輪胎、把手。'
  },

  /* 章節：units 為包含的單元 [第一個, 最後一個]，從 0 起算（主選單與任務頁共用） */
  chapters: [
    { no: '第一章', title: '認識 Blender 工作區', units: [0, 4] },
    { no: '第二章', title: '修改器', units: [5, 7] },
    { no: '第三章', title: '材質', units: [8, 9] }
  ],

  units: [
    /* ------------------------------------------------------------- */
    {
      no: '01', title: '工作區域', sub: '介面配置・檢視模式・存檔與匯出',
      steps: [
        { setup: 'fresh', who: 'system', say: '連線完成。歡迎進入 Blender 練習環境！' },
        { who: 'protagonist', style: 'monologue', pose: 'thinking', say: '這就是 Blender……按鈕也太多了吧。' },
        { who: 'system', spot: 'menus', say: '最上方是〔選單列〕。File（檔案）、Edit（編輯）……存檔、匯入、匯出都在這裡。' },
        { who: 'system', spot: 'workspaces', say: '右邊這排是〔工作區分頁〕。現在位於 Layout；之後建模時，常會切換到 Modeling。' },
        { who: 'system', spot: 'viewport', say: '中間最大的區域是〔3D 視窗〕，所有模型都在這裡觀察與操作。' },
        { who: 'system', spot: 'info', say: '左上角顯示目前的視角——User Perspective（使用者透視），以及選取中的物件 Cube。' },
        { who: 'system', spot: 'toolbar', say: '左側是〔工具列〕：選取、移動、旋轉、縮放……滑鼠停在按鈕上，可以看到名稱與快捷鍵。' },
        { who: 'system', spot: 'outliner', say: '右上是〔場景資訊〕（Outliner），列出場景中所有物件：攝影機、方塊、燈光。點名稱也能選取物件。' },
        { who: 'system', spot: 'properties', say: '右下是〔屬性面板〕，會顯示方塊的位置（Location）、旋轉（Rotation）與縮放（Scale）。' },
        { who: 'system', spot: 'mode', say: '這是〔模式選單〕。現在是 Object Mode（物件模式）；之後會學到切換成 Edit Mode（編輯模式）。' },
        {
          who: 'system', spot: 'xray',
          say: '先試試〔透視模式〕：按 [Alt]+[Z]，或點擊這個按鈕，開啟 X 光透視。',
          task: { title: '開啟透視模式', hint: '按住 Alt 再按 Z。', items: [{ label: '開啟透視（Alt+Z）', state: 'xrayOn' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '方塊變成半透明了，連背面的邊都看得到。' },
        {
          who: 'system', spot: 'xray',
          say: '被擋住的點和線，在透視模式下也能選到。現在再按一次 [Alt]+[Z] 關閉透視。',
          task: { title: '關閉透視模式', items: [{ label: '關閉透視（Alt+Z）', state: 'xrayOff' }] }
        },
        { who: 'system', spot: 'shading', say: '透視按鈕右邊這四顆是〔檢視模式〕：線框、實體、材質預覽、算圖。平常建模用的是第二顆〔實體〕。' },
        {
          who: 'system', spot: 'shading',
          say: '點擊第一顆，切換到〔線框檢視〕（Wireframe）。',
          task: { title: '線框檢視', hint: '四顆圓形按鈕的第一顆。快捷鍵是 Shift+Z，或按 Z 打開檢視選單。', items: [{ label: '切換到 Wireframe', event: 'shading', where: { mode: 'wire' } }] }
        },
        { who: 'system', say: '線框檢視只顯示模型的邊線，適合檢查布線與內部結構。〔透視〕則是保留表面，只讓它變成半透明。' },
        {
          who: 'system', spot: 'shading', action: 'paint',
          say: '方塊剛加上了藍色材質，但線框和實體都看不到顏色。點擊第三顆，切換到〔材質預覽〕（Material Preview）。',
          task: { title: '材質檢視', hint: '四顆圓形按鈕的第三顆。也可以按 Z，再選 Material Preview。', items: [{ label: '切換到 Material Preview', event: 'shading', where: { mode: 'material' } }] }
        },
        {
          who: 'system', spot: 'shading',
          say: '材質預覽會顯示顏色與貼圖，適合檢查外觀。第四顆〔算圖〕（Rendered）則會加上場景的燈光。看完後切回第二顆〔實體〕（Solid）。',
          task: { title: '切回實體檢視', hint: '四顆圓形按鈕的第二顆。', items: [{ label: '切換到 Solid', event: 'shading', where: { mode: 'solid' } }] }
        },
        {
          who: 'system', spot: 'file',
          say: '最後是檔案操作。點擊左上角的 File 選單。',
          task: { title: '打開 File 選單', items: [{ label: '點擊 File', event: 'menu.open', where: { name: 'File' } }] }
        },
        { who: 'system', say: 'Save 是〔存檔〕；Import 是〔匯入〕，把其他檔案放進場景；Export 是〔匯出〕，把模型交給遊戲引擎或其他軟體使用。' },
        {
          who: 'system',
          say: '按 [Ctrl]+[S] 存檔。第一次存檔時，要先幫檔案取名字。',
          task: { title: '存檔', hint: '在 3D 視窗中按 Ctrl+S，輸入檔名後按「儲存」。也可以從 File → Save。', items: [{ label: '存檔（Ctrl+S）', event: 'file.save' }] }
        },
        { who: 'system', say: '匯出時要選格式，最常用的是 OBJ 和 FBX。〔OBJ〕只存模型的形狀與基本材質，幾乎所有 3D 軟體都能開，適合靜態道具。' },
        { who: 'system', say: '〔FBX〕還能存骨架與動畫，遊戲引擎常用，適合角色或會動的物件。簡單記：不會動用 OBJ，會動用 FBX。' },
        {
          who: 'system', spot: 'file',
          say: '試試匯出：File → Export，從 OBJ 或 FBX 選一種。',
          task: { title: '匯出模型', hint: '打開 File，把滑鼠移到 Export，再點擊 Wavefront OBJ (.obj) 或 FBX (.fbx)。出現匯出視窗後，按右下角的藍色按鈕。', items: [{ label: '從 File → Export 匯出', event: 'file.export' }] }
        },
        { who: 'protagonist', pose: 'terminal', say: '存檔、匯入、匯出……好，記住了。' }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      no: '02', title: '視角與物件操作', sub: '視角與聚焦｜G R S｜擺放道具｜3D 游標｜Ctrl+Z',
      steps: [
        { setup: 'scene', who: 'system', say: '先學會「看」。3D 視窗的視角可以旋轉、平移、縮放。' },
        {
          who: 'system', spot: 'nav',
          say: '按住〔滑鼠中鍵〕拖曳，旋轉視角。沒有中鍵的話，可以拖曳右上角的座標軸球。',
          task: { title: '旋轉視角', hint: '滑鼠中鍵＝按下滾輪。沒有中鍵時，按住右上角的 XYZ 座標軸球拖曳。', items: [{ label: '旋轉視角', event: 'view.orbit', min: 1.6 }] }
        },
        {
          who: 'system', spot: 'nav',
          say: '按住 [Shift]＋〔中鍵〕拖曳，可以平移視角。也可以拖曳右側的手掌圖示。',
          task: { title: '平移視角', items: [{ label: '平移視角', event: 'view.pan', min: 160 }] }
        },
        {
          who: 'system', spot: 'nav',
          say: '滾動〔滑鼠滾輪〕可以縮放視角，或是拖曳放大鏡圖示。',
          task: { title: '縮放視角', items: [{ label: '放大或縮小', event: 'view.zoom', min: 4 }] }
        },
        {
          who: 'system', action: 'farView',
          say: '糟糕，畫面拉太遠，方塊變得好小！選取模型後，按 [Numpad .]（數字鍵盤的小數點）就能快速聚焦。筆電沒有數字鍵盤，可以按 [`]，再選 View Selected。',
          task: { title: '聚焦模型', hint: '` 鍵在 Esc 下方。兩種按鍵都不方便時，用上方選單 View → Frame Selected。', items: [{ label: '聚焦選取的方塊', event: 'view.frame', where: { all: false } }] }
        },
        { who: 'system', say: '按 [Home] 則會顯示場景中的所有物件。有些筆電要按 [Fn] 加方向鍵，或從選單 View → Frame All。' },
        { who: 'protagonist', pose: 'normal', say: '旋轉、平移、縮放，迷路了就聚焦——這樣就不會找不到模型了。' },
        {
          who: 'system', action: 'deselect',
          say: '接下來移動物件本身。先用〔左鍵〕點選方塊，被選取的物件會出現橘色外框。',
          task: { title: '選取方塊', hint: '在方塊上按一下滑鼠左鍵；點空白處會取消選取。', items: [{ label: '選取 Cube', state: 'cubeSelected' }] }
        },
        {
          who: 'system',
          say: '按 [G] 移動（Grab），移動滑鼠後按〔左鍵〕確定；按〔右鍵〕或 [Esc] 取消。',
          task: { title: '移動物件', hint: '滑鼠游標要在 3D 視窗內，按一下 G 鍵，不用按住。', items: [{ label: '用 G 移動方塊', event: 'transform.confirm', where: { type: 'G', mode: 'object' } }] }
        },
        {
          who: 'system',
          say: '[R] 是旋轉（Rotate），[S] 是縮放（Scale），操作方式和 [G] 一樣。',
          task: {
            title: '旋轉與縮放', items: [
              { label: '用 R 旋轉', event: 'transform.confirm', where: { type: 'R', mode: 'object' } },
              { label: '用 S 縮放', event: 'transform.confirm', where: { type: 'S', mode: 'object' } }
            ]
          }
        },
        {
          who: 'system',
          say: '操作時再按 [X]、[Y] 或 [Z]，就只會沿著那個軸變動。試試 [G] → [Z]，讓方塊上下移動。',
          task: { title: '限制軸向', hint: '先按 G，再按 Z，移動滑鼠，最後按左鍵確定。', items: [{ label: 'G → Z 沿 Z 軸移動', event: 'transform.confirm', where: { type: 'G', axis: 'Z' } }] }
        },
        {
          who: 'system', spot: 'toolbar',
          say: '左側工具列也有移動、旋轉、縮放工具。選擇後物件上會出現把手，拖曳彩色箭頭或圓環就能操作。',
          task: { title: '使用工具把手', hint: '點擊工具列第三顆（Move），再拖曳方塊上的彩色箭頭。', items: [{ label: '用工具把手操作一次', event: 'transform.confirm', where: { via: 'gizmo' } }] }
        },
        { setup: 'propTarget', who: 'system', say: '練習擺道具！場景中出現了青色虛線框。把方塊放進框裡——位置、角度、大小都要吻合。' },
        {
          who: 'system', spot: 'navball',
          say: '只從一個角度看，很容易擺錯位置。點擊右上角〔座標軸球〕的圓點，可以切換到正上方、側面、正面來檢查。',
          task: {
            title: '從不同角度看', hint: '有寫 Y 的綠點是背面，沒有字的才是正面。數字鍵盤：7 上面、3 側面、1 正面。筆電可以按 ` 鍵（Esc 下方），再選 Top、Right、Front。', items: [
              { label: '藍色 Z：從正上方看', event: 'view.align', where: { axis: 'Z' } },
              { label: '紅色 X：從側面看', event: 'view.align', where: { axis: 'X' } },
              { label: '沒有字的綠點：從正面看', event: 'view.align', where: { axis: 'Y', sgn: -1 } }
            ]
          }
        },
        {
          who: 'system',
          say: '這些視角沒有遠近感，比較容易對齊。要回到立體視角，用〔滑鼠中鍵〕或座標軸球拖曳一下就好。',
          task: { title: '回到立體視角', hint: '按住滑鼠中鍵拖曳，或按住座標軸球拖曳。', items: [{ label: '旋轉視角', event: 'view.orbit', min: 0.6 }] }
        },
        {
          who: 'system',
          say: '開始擺放，記得隨時換角度檢查。按住 [Ctrl] 會吸附整數；也能直接輸入數字，例如 [G] [X] [3] [Enter]。',
          task: {
            title: '擺放道具',
            hint: '目標：位置 (3, 2, 1.5)、Z 軸旋轉 45°、大小 1.5 倍。可以用 G X 3、G Y 2、G Z 1.5、R Z 45、S 1.5，或直接在右側屬性面板輸入數值。',
            items: [
              { label: '位置吻合', state: 'propLoc' },
              { label: '角度吻合（Z 軸 45°）', state: 'propRot' },
              { label: '大小吻合（1.5 倍）', state: 'propScale' }
            ]
          }
        },
        { who: 'protagonist', pose: 'normal', say: '剛好放進去了！' },
        { setup: 'scene', who: 'system', say: '補充一個常遇到的狀況：紅白相間的圓圈叫〔3D 游標〕，新增的物件會出現在它的位置。平常放在原點就好。' },
        {
          who: 'system',
          say: '按住 [Shift] 再點〔右鍵〕，就會移動 3D 游標，很容易不小心按到。先把它移走，再按 [Shift]+[C] 讓它回到原點。',
          task: {
            title: '3D 游標回原點', hint: '也可以點工具列第二顆（Cursor），再點空白處移動游標；用完記得切回第一顆選取工具。', items: [
              { label: 'Shift+右鍵 移動 3D 游標', event: 'cursor.set' },
              { label: 'Shift+C 回到原點', event: 'cursor.reset', needs: 0 }
            ]
          }
        },
        { who: 'system', say: '[Shift]+[C] 會同時顯示全部物件。不想改變畫面的話，可以按 [Shift]+[S]，再選 Cursor to World Origin。' },
        { who: 'system', say: '擺錯了也沒關係。[Ctrl]+[Z] 可以復原上一步；[Ctrl]+[Shift]+[Z] 則是重做。' },
        {
          who: 'system',
          say: '先把方塊隨便移走，再按 [Ctrl]+[Z] 把它復原。',
          task: {
            title: '復原', items: [
              { label: '隨便移動方塊', event: 'transform.confirm', where: { mode: 'object' } },
              { label: '按 Ctrl+Z 復原', event: 'undo', needs: 0 }
            ]
          }
        },
        { who: 'protagonist', pose: 'thinking', style: 'monologue', say: '有復原就不怕手滑了。' }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      no: '03', title: '基本模型', sub: 'Shift+A 與 Add 選單｜六種常用模型｜調整邊數', allowAdd: true,
      steps: [
        { setup: 'scene', who: 'system', say: '到目前為止只用過方塊。Blender 還內建了其他〔基本模型〕，做任何東西，通常都從其中一個開始。' },
        {
          who: 'system',
          say: '先把場景清空。選取方塊，按 [X]，再點 Delete 確認。',
          task: { title: '刪除方塊', hint: '方塊要有橘色外框才算選取。也可以按 Delete 鍵，會直接刪除。', items: [{ label: '刪除 Cube', state: 'cubeGone' }] }
        },
        {
          setup: 'shelf', who: 'system',
          say: '新增模型的快捷鍵是 [Shift]+[A]。滑鼠移到 3D 視窗內，按 [Shift]+[A]，再從 Mesh 裡任選一個你喜歡的模型。',
          task: {
            title: '用快捷鍵新增一個模型', hint: '先按住 Shift，再按 A。選單打開後，滑鼠移到 Mesh，右邊會展開模型清單。可選 Plane、Cube、UV Sphere、Cylinder、Cone、Torus。', items: [
              { label: '按 Shift+A 打開新增選單', event: 'menu.open', where: { name: 'Add', via: 'key' } },
              { label: '從 Mesh 任選一個模型', event: 'object.add', needs: 0 }
            ]
          }
        },
        { who: 'system', shelve: 'last', say: '{info}完成的模型會先收到後排。' },
        {
          who: 'system', spot: 'add',
          say: '忘記快捷鍵也沒關係，點擊上方的〔Add〕，選單內容一樣。請再新增至少一個，其他的想試就試，不想試可以直接繼續。',
          task: {
            title: '從 Add 選單新增（至少兩個）', hint: 'Add 在 3D 視窗上方，Select 的右邊。前面新增的那個也算，所以只要再加一個。', items: [
              { label: '點擊上方的 Add', event: 'menu.open', where: { name: 'Add', via: 'header' } },
              { label: '至少新增兩種模型', state: 'shelf2' },
              { label: '平面 Plane', event: 'object.add', where: { kind: 'plane' }, optional: true },
              { label: '立方體 Cube', event: 'object.add', where: { kind: 'cube' }, optional: true },
              { label: '球體 UV Sphere', event: 'object.add', where: { kind: 'sphere' }, optional: true },
              { label: '圓柱 Cylinder', event: 'object.add', where: { kind: 'cylinder' }, optional: true },
              { label: '圓錐 Cone', event: 'object.add', where: { kind: 'cone' }, optional: true },
              { label: '圓環 Torus', event: 'object.add', where: { kind: 'torus' }, optional: true }
            ]
          }
        },
        { who: 'system', shelve: 'all', lockAdd: true, say: '這就是六種常用的基本模型，剛才沒新增的也補上了。' },
        { who: 'system', lockAdd: true, say: '〔平面〕做地板、牆面；〔立方體〕做箱子、家具；〔球體〕做球、燈泡。' },
        { who: 'system', lockAdd: true, say: '〔圓柱〕做水桶、杯子；〔圓錐〕做交通錐、樹；〔圓環〕做輪胎、把手。' },
        {
          who: 'system', lockAdd: true, action: 'deselect',
          say: '認一認：點選〔圓環〕，再點選〔圓柱〕。',
          task: {
            title: '認識基本模型', items: [
              { label: '點選圓環（Torus）', event: 'select', where: { kind: 'torus' } },
              { label: '點選圓柱（Cylinder）', event: 'select', where: { kind: 'cylinder' }, needs: 0 }
            ]
          }
        },
        {
          who: 'system', lockAdd: true, action: 'deselect',
          say: '想一次選好幾個，就按住 [Shift] 再點。試試同時選取〔圓環〕和〔圓柱〕。',
          task: { title: '選取多個物件', hint: '先點圓環，再按住 Shift 點圓柱。多選了別的，就點空白處重來。', items: [{ label: '同時選取圓環與圓柱', state: 'torusAndCylinder' }] }
        },
        { who: 'system', lockAdd: true, say: '選取多個物件後，移動、旋轉、縮放、刪除都會一起套用。外框較亮的，是最後選取的〔作用中物件〕。' },
        { who: 'protagonist', pose: 'thinking', style: 'monologue', lockAdd: true, say: '先看東西像哪個形狀，再決定從哪個開始……' },
        {
          setup: 'empty', who: 'system', spot: 'op',
          say: '模型的面數，可以在左邊的〔物件資訊〕面板修改，剛新增時就會出現。新增一個圓柱，把 Vertices（邊數）從 32 改成 8。',
          task: {
            title: '調整邊數', hint: '點一下左邊 Vertices 的數字，輸入 8 後按 Enter，也可以按旁邊的箭頭增減。面板不見了？先按 Ctrl+Z 移除圓柱，再重新新增一個。', items: [
              { label: '新增 Cylinder', event: 'object.add', where: { kind: 'cylinder' } },
              { label: 'Vertices 改成 8', state: 'cylinder8' }
            ]
          }
        },
        { who: 'system', say: '32 邊的圓柱有 34 個面，8 邊只剩 10 個面。低模作品會用較少的邊數，來控制面數。' },
        { who: 'system', say: '要注意：一旦移動或點選其他東西，物件資訊面板就會消失，所以要先改好數值，再做其他操作。' },
        { who: 'system', say: '真正的 Blender 中，這個面板在 3D 視窗的左下角。如果只看到標題「Add Cylinder」，點一下就會展開。' },
        {
          who: 'system',
          say: '小測驗：這些道具，應該從哪個基本模型開始做？',
          task: {
            title: '選出適合的模型', items: [
              { label: '水桶', quiz: ['平面', '圓柱', '圓環', '球體'], answer: 1, hint: '水桶從上面看是圓的，從側面看是直的。' },
              { label: '交通錐', quiz: ['圓錐', '圓柱', '立方體', '球體'], answer: 0, hint: '交通錐下面寬、上面尖。' },
              { label: '輪胎', quiz: ['球體', '圓錐', '平面', '圓環'], answer: 3, hint: '輪胎中間是空的。' }
            ]
          }
        },
        { who: 'protagonist', pose: 'normal', say: '只要先看出大概的形狀，就知道要從哪裡開始了。' },
        {
          setup: 'empty', who: 'system',
          say: '最後來組一棵小樹。先做樹幹：新增一個圓柱，把 Radius（半徑）改成 0.3。',
          task: { title: '製作樹幹', hint: 'Shift+A → Mesh → Cylinder，再到左邊的物件資訊面板把 Radius 改成 0.3。', items: [{ label: '做出細長的圓柱', state: 'trunk' }] }
        },
        {
          who: 'system',
          say: '再新增一個圓錐（Cone）當樹葉，按 [G] → [Z] 往上移，讓它套在樹幹頂端。',
          task: {
            title: '加上樹葉', hint: '新增 Cone 後，依序按 G、Z、1.5、Enter，就會剛好套在樹幹上。', items: [
              { label: '新增 Cone', state: 'crown' },
              { label: '移到樹幹頂端', state: 'crownOnTrunk' }
            ]
          }
        },
        { who: 'protagonist', pose: 'normal', say: '兩個基本模型，就組出一棵樹了！' },
        { who: 'system', say: '很多道具都是這樣拼出來的。如果基本模型的形狀還不夠，就要進入下一個單元：修改點、線、面。' }
      ]
    },

    /* ------------------------------------------------------------- */
    {
      no: '04', title: '編輯模式：點、線、面', sub: 'Tab 切換模式｜1 2 3 選取模式｜移動點線面',
      steps: [
        { setup: 'scene', who: 'system', say: '到目前為止都在〔物件模式〕，移動的是整個物件。想修改形狀，就要進入〔編輯模式〕。' },
        {
          who: 'system', spot: 'mode',
          say: '選取方塊後按 [Tab]，切換到編輯模式。',
          task: { title: '進入編輯模式', hint: '先點選方塊，再按 Tab。', items: [{ label: '按 Tab 進入 Edit Mode', state: 'editMode' }] }
        },
        { who: 'system', spot: 'toolbar', say: '工具列多了很多建模工具：擠出、內嵌、倒角、環切……這些會在單元 5 學到。' },
        { who: 'system', spot: 'selectModes', say: '模型由〔點〕、〔線〕、〔面〕組成。按鍵盤上方的 [1] [2] [3] 切換選取模式，或點擊這三顆按鈕。' },
        {
          who: 'system', spot: 'selectModes',
          say: '按 [1] 切換到點模式，點選任一個頂點。',
          task: { title: '選取點', hint: '用鍵盤上排的數字 1（不是右側數字鍵盤）。', items: [{ label: '在點模式選取頂點', event: 'select.elem', where: { selectMode: 'vertex' } }] }
        },
        {
          who: 'system', spot: 'selectModes',
          say: '按 [2] 切換到線模式，點選一條邊。',
          task: { title: '選取線', items: [{ label: '在線模式選取邊', event: 'select.elem', where: { selectMode: 'edge' } }] }
        },
        {
          who: 'system', spot: 'selectModes',
          say: '按 [3] 切換到面模式，點選一個面。',
          task: { title: '選取面', items: [{ label: '在面模式選取面', event: 'select.elem', where: { selectMode: 'face' } }] }
        },
        {
          who: 'system',
          say: '選取的點、線、面，一樣可以用 [G] [R] [S] 操作。選取方塊的頂面，按 [G] → [Z] 把它往上拉。',
          task: { title: '移動面', hint: '面模式下點選最上面的面，按 G、再按 Z，往上移動滑鼠，按左鍵確定。', items: [{ label: '沿 Z 軸移動一個面', event: 'transform.confirm', where: { mode: 'edit', selectMode: 'face', axis: 'Z' } }] }
        },
        { who: 'protagonist', pose: 'normal', say: '方塊被拉長了……原來形狀是這樣改的。' },
        {
          who: 'system',
          say: '不小心拉太多了？一樣按 [Ctrl]+[Z] 復原。',
          task: { title: '復原', items: [{ label: '在編輯模式按 Ctrl+Z', event: 'undo', where: { mode: 'edit' } }] }
        },
        {
          who: 'system', spot: 'mode',
          say: '最後按 [Tab] 回到物件模式。',
          task: { title: '回到物件模式', items: [{ label: '按 Tab 回到 Object Mode', state: 'objectMode' }] }
        },
        { who: 'system', say: '編輯模式學會了！下一個單元會用到四個常用的建模工具：擠出、內嵌、環切、倒角。' },
        { who: 'protagonist', style: 'monologue', pose: 'terminal', say: '終於要開始建模了。' }
      ]
    },

    /* ------------------------------------------------------------------ */
    {
      no: '05', title: '四個建模工具', sub: '擠出 E｜內嵌 I｜環切 Ctrl+R｜倒角 Ctrl+B', allowModel: true,
      steps: [
        { setup: 'edit', who: 'system', say: '移動點、線、面只能拉扯原本的形狀。想做出新的結構，需要四個工具：〔擠出〕、〔內嵌〕、〔環切〕、〔倒角〕。' },
        { who: 'protagonist', pose: 'thinking', say: '所以複雜的模型，也是從一個方塊慢慢做出來的？' },
        { who: 'system', spot: 'toolbar', say: '沒錯。四個工具都在左側工具列，也都有快捷鍵。方塊已經在編輯模式，並選取了頂面，我們一個一個試。' },

        { who: 'system', say: '第一個：〔擠出 Extrude〕。從選取的面長出新的一段，像擠牙膏一樣。桌腳、把手、樓層都靠它。' },
        {
          who: 'system',
          say: '按 [E]，把滑鼠往上移動，按左鍵確定。按錯了可以按右鍵取消。',
          task: { title: '擠出', hint: '頂面要先選取（按 3 切到面模式，再點最上面的面）。按 E 之後不用按住，直接移動滑鼠。', items: [{ label: '按 E，把頂面往外擠出', event: 'mesh.op', where: { op: 'extrude', dir: 'out' } }] }
        },
        {
          who: 'system', spot: 'op',
          say: '和新增模型一樣，左下角會出現設定面板。Move Z 就是擠出的長度，可以再修改。按 [空白鍵] 繼續。'
        },
        { who: 'system', say: '小提醒：在真正的 Blender 中，按 [E] 後再按右鍵，只會取消移動，重疊的新面還留著。想完全取消，要再按 [Ctrl]+[Z]。' },

        { setup: 'edit', who: 'system', say: '第二個：〔內嵌 Inset〕。在選取的面裡面，再做出一個比較小的面。窗框、螢幕邊框、箱子的邊緣都會用到。' },
        {
          who: 'system',
          say: '按 [I]，把滑鼠往面的中心移動，按左鍵確定。',
          task: { title: '內嵌', hint: '先選取一個面。按 I 之後，滑鼠越靠近中心，內側的面越小。', items: [{ label: '按 I，在頂面做出內框', event: 'mesh.op', where: { op: 'inset' } }] }
        },
        {
          who: 'system',
          say: '現在選取的是內側的面。直接按 [E]，這次把滑鼠往下移動，看看會發生什麼事。',
          task: { title: '向內擠出', hint: '內側的面要保持選取。按 E，滑鼠往下移動。選錯面時按 Ctrl+Z 回到上一步。', items: [{ label: '把內側的面往內擠出', event: 'mesh.op', where: { op: 'extrude', dir: 'in' } }] }
        },
        { who: 'protagonist', pose: 'normal', say: '變成一個凹洞了！內嵌加上擠出，就能做出容器。' },

        { setup: 'edit', who: 'system', say: '第三個：〔環切 Loop Cut〕。沿著模型切一整圈，增加新的邊。需要更多分段，或想在中間加細節時使用。' },
        {
          who: 'system',
          say: '按 [Ctrl]+[R]，把滑鼠移到方塊的邊上，會出現黃線。點左鍵決定位置，移動滑鼠調整，再點一次左鍵確定。',
          task: { title: '環切', hint: '黃線會垂直切過滑鼠旁邊的邊。第二次改按右鍵，切線會停在正中央。', items: [{ label: '按 Ctrl+R 切一圈', event: 'mesh.op', where: { op: 'loopcut' } }] }
        },
        {
          who: 'system', spot: 'op',
          say: '想多切幾刀，可以把左下角的 Number of Cuts 改成 3。看到黃線時，用滾輪也能增加刀數。',
          task: { title: '增加刀數', hint: '面板不見了就再按一次 Ctrl+R，看到黃線時把滾輪往上滾兩格（或按數字 3），再點兩下左鍵。', items: [{ label: '切出 3 刀', state: 'cuts3' }] }
        },

        { setup: 'edit', who: 'system', say: '第四個：〔倒角 Bevel〕。把銳利的邊切成斜面或圓角。真實的物品很少有完全銳利的邊，加上倒角會更逼真。' },
        {
          who: 'system', spot: 'selectModes',
          say: '倒角是針對〔邊〕。按 [2] 切換到線模式，選取方塊的一條邊。',
          task: { title: '選取一條邊', hint: '用鍵盤上排的數字 2，再點選靠近你的一條邊。', items: [{ label: '在線模式選取邊', event: 'select.elem', where: { selectMode: 'edge' } }] }
        },
        {
          who: 'system',
          say: '按 [Ctrl]+[B]，把滑鼠往外移動，按左鍵確定。',
          task: { title: '倒角', hint: '滑鼠離選取的邊越遠，倒角越寬。', items: [{ label: '按 Ctrl+B，把邊切成斜面', event: 'mesh.op', where: { op: 'bevel' } }] }
        },
        {
          who: 'system', spot: 'op',
          say: '把面板的 Segments 改成 4 以上，斜面就會變成圓角。倒角時也可以用滾輪調整。',
          task: { title: '斜面變圓角', hint: '面板不見了就按 Ctrl+Z 回到倒角前，重新按 Ctrl+B，移動滑鼠後把滾輪往上滾。', items: [{ label: 'Segments 達到 4 以上', state: 'round4' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '哇，真的變圓滑了。' },

        { setup: 'edit', who: 'system', spot: 'toolbar', say: '不想記快捷鍵也沒關係。點選左側工具列的 Inset Faces，面上會出現〔黃色圓圈〕，拖曳它就能內嵌。' },
        {
          who: 'system',
          say: '選取內嵌工具，拖曳黃色圓圈往中心移動。',
          task: { title: '用工具列操作', hint: '工具列圖示停留一下會顯示名稱。按住黃色圓圈的線，往中心拖曳。', items: [{ label: '點選 Inset Faces 工具', event: 'tool', where: { name: 'inset' } }, { label: '拖曳黃色圓圈', event: 'mesh.op', where: { op: 'inset', via: 'gizmo' } }] }
        },
        { who: 'system', say: '擠出與倒角也有黃色拉桿可以拖曳，環切工具則是移到邊上直接點選。操作完，按工具列最上面的 Select Box 就能恢復選取。' },

        { setup: 'edit', who: 'system', say: '最後，把學到的工具組合起來，做一個〔收納箱〕。順序是：內嵌 → 往下擠出 → 外側的邊加上倒角。' },
        {
          who: 'system',
          say: '選取頂面，用 [I] 做出箱子邊緣，再用 [E] 往下挖深。',
          task: { title: '收納箱：挖空', hint: '內嵌不要太厚，大約留一圈邊緣。往下擠出時，可以直接輸入 -1.5 再按 Enter。做錯就按 Ctrl+Z。', items: [{ label: '內嵌頂面，做出邊緣', event: 'mesh.op', where: { op: 'inset' } }, { label: '往下擠出，深度超過 1 m', state: 'openBox' }] }
        },
        {
          who: 'system',
          say: '按 [2] 切到線模式，選取箱子外側的邊，用 [Ctrl]+[B] 倒角。按住 [Shift] 可以一次選多條。',
          task: { title: '收納箱：修飾邊緣', hint: '先按 2，再點選外側的直邊。選好後按 Ctrl+B，移動滑鼠，按左鍵確定。', items: [{ label: '倒角外側的邊', event: 'mesh.op', where: { op: 'bevel' } }] }
        },
        {
          who: 'system', spot: 'mode',
          say: '按 [Tab] 回到物件模式，看看你的成品。',
          task: { title: '查看成品', items: [{ label: '按 Tab 回到 Object Mode', state: 'objectMode' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '從一個方塊變成收納箱……我做出第一個模型了！' },
        { who: 'system', say: '四個工具都學會了。〔擠出〕長出結構，〔內嵌〕做出邊框，〔環切〕增加分段，〔倒角〕修飾邊緣。多數道具都能用它們完成。' },
        { who: 'protagonist', style: 'monologue', pose: 'terminal', say: '有了這些，應該可以開始做自己的作品了。' }
      ]
    },

    /* ================= 第二章：修改器 ================= */
    {
      no: '06', title: '鏡像與陣列', sub: 'Mirror｜Array', allowMod: true,
      steps: [
        { setup: 'half', who: 'system', say: '歡迎來到第二章。這次要認識〔修改器 Modifier〕：不直接改動模型，而是幫模型套上一層「效果」，隨時可以調整或拿掉。' },
        { who: 'protagonist', pose: 'thinking', say: '這個機器人……怎麼只有一半？' },
        { who: 'system', say: '故意的。左右對稱的東西，只要做一半，另一半交給修改器。' },
        {
          who: 'system', spot: 'modtab',
          say: '修改器在右下方的屬性編輯器。點選左側的〔扳手〕圖示。',
          task: { title: '打開修改器分頁', hint: '屬性編輯器左側有一排圖示，扳手就是修改器。', items: [{ label: '點選扳手分頁', event: 'proptab', where: { name: 'wrench' } }] }
        },
        {
          who: 'system', spot: 'modbody',
          say: '按 [Add Modifier]，選擇 Generate（生成）裡的 Mirror（鏡像）。',
          task: { title: '加上鏡像', hint: 'Add Modifier → Generate → Mirror。名稱照英文字母排列，選單有附中文。', items: [{ label: '新增 Mirror 修改器', event: 'mod.add', where: { type: 'mirror' } }] }
        },
        { who: 'protagonist', pose: 'normal', say: '另一半自己長出來了！' },
        { who: 'system', spot: 'modbody', say: 'Axis 是鏡像的方向，目前是 X（左右）。鏡像的中心是物件的〔原點〕，也就是橘色小點。模型要沿著原點做一半，兩邊才接得起來。' },
        {
          who: 'system',
          say: '按 [Tab] 進入編輯模式，手臂末端的面已經選好了。按 [G] 再按 [X]，把手臂拉長或縮短。',
          task: { title: '只改一邊', hint: '先按 Tab，再依序按 G、X，移動滑鼠後按左鍵。面沒有選到時，按 3 再點選手臂的末端。', items: [{ label: '進入 Edit Mode', event: 'mode', where: { mode: 'edit' } }, { label: '用 G 移動手臂', event: 'transform.confirm', where: { type: 'G', mode: 'edit' } }] }
        },
        { who: 'system', say: '兩隻手臂會同時改變。另一半沒有點可以選，因為它是修改器算出來的，不是真的網格。' },

        { setup: 'step', who: 'system', say: '接著是〔陣列 Array〕，把模型重複排列。樓梯、柵欄、磚牆、輪胎紋都用得到。這裡有一階樓梯，我們把它變成一整座。' },
        {
          who: 'system', spot: 'modbody',
          say: '一樣從 [Add Modifier] 的 Generate，加入 Array（陣列）。',
          task: { title: '加上陣列', hint: 'Generate 選單的第一個就是 Array。下面的 Array (Legacy) 是舊版，這裡不用。', items: [{ label: '新增 Array 修改器', event: 'mod.add', where: { type: 'array' } }] }
        },
        { who: 'system', spot: 'modbody', say: 'Count 是數量，Offset 是每一個的間隔。Relative 表示以〔模型本身的大小〕為單位：X 填 1，就是往 X 方向移動一個模型的寬度。' },
        {
          who: 'system',
          say: '樓梯要往〔後方〕和〔上方〕走。把 Offset 改成 X 為 0、Y 為 1、Z 為 1，再把 Count 增加到 6 以上。',
          task: { title: '做出樓梯', hint: '點一下數字就能直接輸入，按 Enter 確定；也可以按左右的箭頭。', items: [{ label: 'Offset：X 0、Y 1、Z 1', state: 'stairDir' }, { label: 'Count 達到 6 以上', state: 'count6' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '改一個數字，樓梯就變長了。要是用複製的，得一階一階擺。' },
        { who: 'system', say: '這就是修改器的好處：〔非破壞性〕。數字隨時能改，原本的模型一直保持簡單。' }
      ]
    },

    /* ------------------------------------------------------------------ */
    {
      no: '07', title: '厚度、平滑與倒角', sub: 'Solidify｜Subdivision Surface｜Bevel', allowMod: true,
      steps: [
        { setup: 'openbox', who: 'system', say: '這個盒子只有外皮，像紙一樣沒有厚度。放進遊戲或 3D 列印都會出問題，要用〔實體化 Solidify〕加上厚度。' },
        {
          who: 'system', spot: 'modbody', tab: 'wrench',
          say: '在 [Add Modifier] 的 Generate 加入 Solidify，再把 Thickness（厚度）調到 0.15 以上。',
          task: { title: '加上厚度', hint: '預設厚度只有 0.01 m，幾乎看不出來。按 Thickness 右邊的箭頭，或直接輸入 0.2。', items: [{ label: '新增 Solidify 修改器', event: 'mod.add', where: { type: 'solidify' } }, { label: 'Thickness 達到 0.15', state: 'thick' }] }
        },
        { who: 'system', say: '杯子、盒子、窗框、衣服，都可以先做一層薄面，再用 Solidify 給它厚度。' },

        { setup: 'block', who: 'system', say: '第二個是〔細分曲面 Subdivision Surface〕。它把每個面切得更細，同時讓形狀變圓滑。角色、布料、有機造型都靠它。' },
        {
          who: 'system', spot: 'modbody', tab: 'wrench',
          say: '加入 Subdivision Surface，把 Levels Viewport 從 1 調到 2 以上。',
          task: { title: '讓方塊變圓', hint: 'Generate 選單中的 Subdivision Surface。Levels 每加 1，面數就變成 4 倍。', items: [{ label: '新增 Subdivision Surface', event: 'mod.add', where: { type: 'subsurf' } }, { label: 'Levels Viewport 達到 2', state: 'level2' }] }
        },
        { who: 'protagonist', pose: 'thinking', say: '方塊變成球了……可是表面還是一格一格的。' },
        { who: 'system', say: '那是因為每個面都用平的方式打光。在真正的 Blender 中，回到物件模式按滑鼠右鍵，選 Shade Smooth，看起來就會平滑。Levels 不要調太高，面數會暴增，電腦會變慢。' },

        { setup: 'block', who: 'system', say: '第三個是〔倒角 Bevel〕。效果和單元 5 的 [Ctrl]+[B] 相同，但做成修改器後，寬度與段數隨時能改。' },
        {
          who: 'system', spot: 'modbody', tab: 'wrench',
          say: '加入 Bevel，把 Segments（段數）調到 3 以上，讓邊緣變圓。',
          task: { title: '一次倒角所有的邊', hint: 'Amount 是倒角寬度，Segments 是分成幾段。', items: [{ label: '新增 Bevel 修改器', event: 'mod.add', where: { type: 'bevel' } }, { label: 'Segments 達到 3', state: 'seg3' }] }
        },
        { who: 'system', spot: 'modbody', say: 'Limit Angle 是 30°，表示只有轉角夠明顯的邊才會倒角。平坦的地方不會多出沒用的面。' },
        { who: 'protagonist', style: 'monologue', pose: 'normal', say: '厚度、平滑、圓角……都不用自己動手拉。' }
      ]
    },

    /* ------------------------------------------------------------------ */
    {
      no: '08', title: '順序與套用', sub: '堆疊順序｜Apply｜收納盒', allowMod: true,
      steps: [
        { setup: 'order', who: 'system', say: '同一個模型可以加很多修改器。它們〔由上往下〕依序計算，所以順序不同，結果就不同。' },
        { who: 'system', spot: 'modbody', tab: 'wrench', say: '這個方塊已經有兩個修改器：先細分成球，再倒角。因為細分後已經沒有明顯的轉角，倒角幾乎沒有作用。' },
        {
          who: 'system', spot: 'modbody',
          say: '把 Bevel 移到最上面試試：點 Bevel 標題右邊的箭頭，選擇 Move to First。',
          task: { title: '調整順序', hint: '每個修改器的標題列有三顆按鈕：眼睛、箭頭、叉號。按箭頭打開選單。真正的 Blender 也可以拖曳標題右側的點點。', items: [{ label: '把 Bevel 移到 Subdivision 上面', state: 'bevelFirst' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '變成圓角方塊了！一樣的兩個修改器，結果差這麼多。' },
        {
          who: 'system', spot: 'modbody',
          say: '標題列的〔眼睛〕可以暫時關掉修改器。關掉再打開，比較看看差別。',
          task: { title: '開關修改器', hint: '按標題列的眼睛圖示。', items: [{ label: '關閉一個修改器', event: 'mod.show', where: { on: false } }, { label: '重新打開', event: 'mod.show', where: { on: true }, needs: 0 }] }
        },
        { who: 'system', say: '確定不再修改時，可以〔套用 Apply〕，把結果變成真正的網格。套用後就能編輯每一個點，但不能再調整數值。' },
        {
          who: 'system', spot: 'modbody',
          say: '從最上面的 Bevel 開始，打開箭頭選單，選擇 Apply。',
          task: { title: '套用修改器', hint: '滑鼠停在修改器面板上按 Ctrl+A 也可以。套用要在物件模式進行。', items: [{ label: '套用 Bevel', event: 'mod.apply', where: { type: 'bevel' } }] }
        },
        {
          who: 'system',
          say: '按 [Tab] 進入編輯模式，看看多了哪些點和線。',
          task: { title: '檢查網格', items: [{ label: '進入 Edit Mode', state: 'editMode' }] }
        },
        { who: 'system', say: '倒角的邊已經變成真的面了。建議先〔存檔〕再套用，套用之後想反悔，只能靠 [Ctrl]+[Z]。' },

        { setup: 'openbox', who: 'system', say: '最後做一個完整的〔收納盒〕。在單元 5，我們用內嵌和擠出慢慢挖；這次只用修改器。' },
        {
          who: 'system', tab: 'wrench',
          say: '依序加入 Solidify 和 Bevel。厚度至少 0.1，倒角的寬度自己決定。',
          task: { title: '收納盒', hint: 'Solidify 要在 Bevel 上面。先有厚度，盒口的邊才能倒角。順序錯了就用 Move to First 調整。', items: [{ label: 'Solidify，厚度 0.1 以上', state: 'boxThick' }, { label: 'Bevel 排在 Solidify 下面', state: 'boxBevel' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '兩個修改器就做完了，而且想改厚度隨時都能改。' },
        { who: 'system', say: '第二章完成。Mirror 做對稱，Array 做重複，Solidify 給厚度，Subdivision 變平滑，Bevel 修邊緣。常見的模型，多半是這幾個的組合。' },
        { who: 'protagonist', style: 'monologue', pose: 'terminal', say: '形狀有了……可是全部都是灰色的。' }
      ]
    },

    /* ================= 第三章：材質 ================= */
    {
      no: '09', title: '第一個材質', sub: 'Base Color｜Metallic｜Roughness｜Emission', allowMat: true,
      steps: [
        { setup: 'ball', who: 'system', say: '第三章：〔材質 Material〕。形狀決定它是什麼，材質決定它看起來像什麼。同一顆球，可以是塑膠、金屬，也可以是燈泡。' },
        {
          who: 'system', spot: 'shading',
          say: '實體檢視看不到材質。先切換到第三顆〔材質預覽 Material Preview〕。',
          task: { title: '切換檢視模式', hint: '右上角四顆圓形按鈕的第三顆；也可以按 Z，再選 Material Preview。', items: [{ label: '切換到 Material Preview', event: 'shading', where: { mode: 'material' } }] }
        },
        {
          who: 'system', spot: 'mattab',
          say: '材質也在屬性編輯器。點選最下面的〔圓球〕圖示。',
          task: { title: '打開材質分頁', items: [{ label: '點選材質分頁', event: 'proptab', where: { name: 'material2' } }] }
        },
        {
          who: 'system', spot: 'matnew',
          say: '這顆球還沒有材質。按 [New] 建立一個。',
          task: { title: '建立材質', items: [{ label: '按 New', event: 'mat.new' }] }
        },
        { who: 'system', spot: 'matbody', say: '出現了一整排設定，全名是 Principled BSDF。不用全部學會，先認識四個最常用的就夠了。' },
        {
          who: 'system', spot: 'matbody',
          say: '第一個是 Base Color（底色）。點一下顏色方塊，在色輪上選一個喜歡的顏色。',
          task: { title: '換顏色', hint: '色輪越靠外側顏色越鮮豔，右邊的長條調整明暗。也可以在 Hex 輸入色碼，例如 ff5533。', items: [{ label: '改變 Base Color', state: 'colored' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '終於不是灰色了！' },
        {
          who: 'system',
          say: '接著是 Metallic（金屬）和 Roughness（粗糙度）。Metallic 拉到 0.9 以上，Roughness 降到 0.25 以下，做出〔亮面金屬〕。',
          task: { title: '亮面金屬', hint: '在藍色長條上左右拖曳。Roughness 越低，反光越清楚。', items: [{ label: 'Metallic 0.9 以上', state: 'metal' }, { label: 'Roughness 0.25 以下', state: 'shiny' }] }
        },
        { who: 'system', say: 'Metallic 通常只用 0 或 1：不是金屬，就是金屬。Roughness 則可以自由調整，霧面塑膠約 0.5，橡膠約 0.9，玻璃珠約 0.1。' },
        {
          who: 'system',
          say: '把它改成〔橡膠〕：Metallic 降回 0.1 以下，Roughness 拉到 0.8 以上。',
          task: { title: '霧面橡膠', items: [{ label: 'Metallic 0.1 以下', state: 'nonMetal' }, { label: 'Roughness 0.8 以上', state: 'rough' }] }
        },
        {
          who: 'system',
          say: '最後是 Emission（自發光）。把 Strength 往上調，物體就會自己發亮，適合做螢幕、燈泡和霓虹燈。',
          task: { title: '讓它發光', hint: 'Emission 在面板最下面。面板太長時可以往下捲動。', items: [{ label: 'Strength 大於 0.5', state: 'glow' }] }
        },
        { who: 'system', say: '四個設定，就能表現大部分的東西：〔底色〕、〔金屬〕、〔粗糙度〕、〔自發光〕。' },
        { who: 'protagonist', style: 'monologue', pose: 'thinking', say: '那如果一個模型要有兩種顏色呢？' }
      ]
    },

    /* ------------------------------------------------------------------ */
    {
      no: '10', title: '一個模型，兩種材質', sub: '材質欄位｜指定給面｜幫收納箱上色', allowMat: true,
      steps: [
        { setup: 'chest', shade: 'material', tab: 'material2', who: 'system', say: '這是單元 5 做過的收納箱。一個模型可以有好幾個材質，再指定哪些面用哪一個。' },
        {
          who: 'system', spot: 'matbody',
          say: '先做箱子外側的材質：按 [New]，選一個底色。這個材質會套用到整個模型。',
          task: { title: '第一個材質', items: [{ label: '按 New', event: 'mat.new' }, { label: '改變 Base Color', state: 'colored' }] }
        },
        {
          who: 'system', spot: 'matslots',
          say: '上方的清單是〔材質欄位〕。按 [＋] 新增一個欄位，再按 [New] 建立第二個材質。',
          task: { title: '第二個材質', hint: '＋ 在清單右邊。新的欄位是空的，要再按一次 New。', items: [{ label: '按 ＋ 新增欄位', event: 'mat.slot' }, { label: '按 New', event: 'mat.new', needs: 0 }] }
        },
        {
          who: 'system', spot: 'matbody',
          say: '幫第二個材質選一個不一樣的顏色。現在看不出變化，因為還沒有任何面使用它。',
          task: { title: '換一個顏色', items: [{ label: '兩個材質的顏色不同', state: 'twoColors' }] }
        },
        {
          who: 'system',
          say: '按 [Tab] 進入編輯模式，選取箱子〔裡面底部〕的面，再按材質面板的 [Assign]（指定）。',
          task: { title: '指定給面', hint: '按 3 切到面模式，點選箱子裡面的底部；按住 Shift 可以多選內側的面。確認清單選的是第二個材質，再按 Assign。', items: [{ label: '進入 Edit Mode', state: 'editMode' }, { label: '把第二個材質指定給選取的面', state: 'twoMats' }] }
        },
        { who: 'protagonist', pose: 'normal', say: '裡面跟外面的顏色不一樣了！' },
        { who: 'system', say: '順序要記住：選取面 → 點選材質 → 按 Assign。只選材質、沒按 Assign，面是不會改變的。' },
        {
          who: 'system',
          say: '最後自由發揮。把箱子調成你想要的樣子，再按 [Tab] 回到物件模式看成品。',
          task: { title: '完成你的收納箱', hint: '可以再指定其他面、調整 Metallic 或 Roughness，也可以加第三個材質。', items: [{ label: '回到 Object Mode', event: 'mode', where: { mode: 'object' } }] }
        },
        {
          who: 'system', spot: 'shading',
          say: '切換到第四顆〔算圖 Rendered〕，看看打光後的效果。',
          task: { title: '看成品', items: [{ label: '切換到 Rendered', event: 'shading', where: { mode: 'rendered' } }] }
        },
        { who: 'system', say: '從一個灰色方塊，到有形狀、有圓角、有顏色的作品。建模、修改器、材質，你都走過一遍了。' },
        { who: 'protagonist', pose: 'normal', say: '這次，真的像是我做出來的東西。' }
      ]
    }
  ],

  /* 結束畫面 */
  finish: {
    title: '任務完成',
    sub: 'Blender 基礎：建模・修改器・材質',
    next: '全部單元都完成了！接下來可以在真正的 Blender 中練習同樣的操作。',
    retry: '重新練習',
    back: '返回主選單'
  },

  /* 導覽介面文字 */
  guideUi: {
    taskLabel: '任務',
    hint: '提示',
    done: '完成！',
    units: '單元',
    collapse: '收合對話',
    expand: '展開對話',
    back: '返回',
    clickToContinue: '點擊繼續',
    goOn: '繼續 ▶',
    unitLocked: '先完成單元 {no}，才能進入這個單元。',
    unitSaved: '單元 {no} 完成，已記錄',
    hasPrim: '這種模型已經在後排了，試試其他的。'
  },

  /* 練習環境（FakeBlender）的提示文字 */
  ui: {
    untitled: '(Unsaved)',
    saved: 'Saved "{name}"',
    noSelection: '請先選取物件（左鍵點選）。',
    noSelectionEdit: '請先選取點、線或面。',
    needMesh: '請先選取方塊，才能進入編輯模式。',
    numInObject: '1／2／3 在編輯模式中才會切換點、線、面。請先按 Tab 進入編輯模式。',
    outlinerEdit: '編輯模式中無法從場景資訊切換物件。',
    toolLater: '「{name}」會在單元 5 學到。',
    opNeedEdit: '這個工具要在編輯模式使用，請先按 Tab。',
    opNeedFace: '請先選取一個面（按 3 切到面模式再點選）。',
    opAllFaces: '現在全部的面都被選取了，請只點選一個面。',
    opNeedEdge: '請先選取要倒角的邊（按 2 切到線模式再點選）。',
    opNeedRing: '把滑鼠移到模型的邊上，出現黃線後再點選。',
    opNoMove: '沒有移動距離，所以沒有變化。按下快捷鍵後要先移動滑鼠，再按左鍵。',
    pies: { ViewPie: 'View', ShadingPie: 'Shading', SnapPie: 'Snap' },
    exportWin: {
      name: '檔名', selOnly: '只匯出選取的物件',
      side: [['Bookmarks', ['Models']], ['System', ['Home', 'Desktop', 'Documents', 'Downloads']], ['Volumes', ['Windows (C:)']]],
      files: ['Builder Project', 'Textures', 'References']
    },
    tabLater: { wrench: '修改器會在第二章學到。', material2: '材質會在第三章學到。' },
    tabLocked: '這個分頁在練習中沒有開放。',
    modLocked: '「{name}」在這個練習中尚未開放。',
    modMax: '練習中最多加 5 個修改器，先移除用不到的。',
    applyInEdit: '套用修改器要在物件模式，請先按 Tab。',
    applyHover: '把滑鼠移到要套用的修改器面板上，再按 Ctrl+A。',
    slotMax: '練習中最多 6 個材質。',
    slotInEdit: '請先按 Tab 回到物件模式，再移除材質欄位。',
    needSlot: '還沒有材質，請先按 New 建立。',
    needFace: '請先選取面（按 3 切到面模式再點選），再按 Assign。',
    addLocked: '這個步驟不需要新增或刪除模型。',
    shelfKeep: '後排的模型先留著，等一下還會用到。',
    addInEdit: '請先按 Tab 回到物件模式。',
    primLocked: '「{name}」在這個練習中用不到，先認識常用的六種。',
    toolLocked: '「{name}」在這個練習中尚未開放。',
    menuLocked: '這個功能在練習環境中沒有開放。',
    workspaceLocked: '這個練習只使用 Layout 工作區。',
    importMsg: '（模擬）匯入 {fmt}：實際的 Blender 會開啟檔案瀏覽器讓你選擇檔案。',
    exportMsg: '（模擬）已匯出「{name}」',
    quitMsg: '（模擬）這裡會關閉 Blender。',
    undoEmpty: '沒有可以復原的步驟了。',
    camView: '攝影機視角在練習中尚未開放。',
    saveTitle: 'Save As（存檔・模擬）',
    saveLabel: '檔名',
    saveOk: '儲存',
    cancel: '取消',
    statusRight: '構築者・Blender 練習環境',
    status: {
      normal: [['左鍵', '選取'], ['中鍵', '旋轉視角'], ['Shift+中鍵', '平移'], ['滾輪', '縮放'], ['G R S', '移動／旋轉／縮放'], ['Tab', '編輯模式']],
      edit: [['左鍵', '選取'], ['1 2 3', '點／線／面'], ['G R S', '移動／旋轉／縮放'], ['A', '全選'], ['Tab', '物件模式']],
      add: [['Shift+A', '新增'], ['X', '刪除']],
      modal: [['左鍵', '確定'], ['右鍵／Esc', '取消'], ['X Y Z', '限制軸向'], ['Ctrl', '吸附'], ['數字', '輸入數值']],
      extrude: [['移動滑鼠', '擠出長度'], ['左鍵', '確定'], ['右鍵／Esc', '取消'], ['數字', '輸入數值']],
      inset: [['移動滑鼠', '厚度'], ['Ctrl', '改調深度'], ['左鍵', '確定'], ['右鍵／Esc', '取消']],
      bevel: [['移動滑鼠', '寬度'], ['滾輪', '段數'], ['左鍵', '確定'], ['右鍵／Esc', '取消']],
      pick: [['移到邊上', '選位置'], ['滾輪', '刀數'], ['左鍵', '決定位置'], ['右鍵／Esc', '取消']],
      loopcut: [['移動滑鼠', '滑動切線'], ['左鍵', '確定'], ['右鍵／Esc', '停在正中央']]
    },
    propFolds: ['Delta Transform', 'Relations', 'Collections', 'Instancing', 'Motion Paths', 'Shading', 'Visibility', 'Viewport Display', 'Line Art', 'Animation', 'Custom Properties'],
    prims: { plane: '平面', cube: '立方體', sphere: '球體', cylinder: '圓柱', cone: '圓錐', torus: '圓環' },
    tools: {
      select: '選取', cursor: '3D 游標', move: '移動', rotate: '旋轉', scale: '縮放', transform: '變換', annotate: '註記', measure: '測量',
      addcube: '新增立方體', extrude: '擠出', inset: '內嵌', bevel: '倒角', loopcut: '環切', knife: '刀具', polybuild: '多邊形建立',
      spin: '旋轉複製', smooth: '平滑', edgeslide: '滑動邊', shrink: '收縮／膨脹', shear: '切變', rip: '撕開'
    },
    zh: {
      Edit: '編輯', Generate: '生成', Deform: '變形', Normals: '法線', Physics: '物理', 'Geometry Nodes': '幾何節點',
      Array: '陣列', 'Array (Legacy)': '舊版陣列', Bevel: '倒角', Boolean: '布林', Mirror: '鏡像', Solidify: '實體化', 'Subdivision Surface': '細分曲面',
      Apply: '套用', 'Move to First': '移到最上面', 'Move to Last': '移到最下面', Relative: '相對', Line: '直線', Circle: '環形', Curve: '曲線',
      'Extrude Faces': '擠出', 'Inset Faces': '內嵌', 'Bevel Edges': '倒角', 'Loop Cut and Slide': '環切', 'View Camera': '攝影機視角',
      Mesh: '網格', Plane: '平面', Cube: '立方體', Circle: '圓形', 'UV Sphere': '球體', Cylinder: '圓柱', Cone: '圓錐', Torus: '圓環', Monkey: '猴頭',
      'Delete selected objects?': '刪除選取的物件？', Delete: '刪除', Cancel: '取消',
      'View Selected': '聚焦選取', 'Cursor to World Origin': '游標回原點', 'Cursor to Selected': '游標移到選取物件',
      Left: '左', Right: '右', Bottom: '下', Top: '上', Front: '前', Back: '後',
      Wireframe: '線框', Solid: '實體', 'Material Preview': '材質預覽', Rendered: '算圖',
      New: '新增', 'Open...': '開啟', 'Open Recent': '最近開啟', Save: '存檔', 'Save As...': '另存新檔', 'Save Copy...': '另存副本',
      Import: '匯入', Export: '匯出', Quit: '離開', Undo: '復原', Redo: '重做', 'Frame Selected': '聚焦選取', 'Frame All': '顯示全部',
      'Perspective/Orthographic': '透視／正交', Viewpoint: '視角', All: '全選', None: '取消選取', Invert: '反選',
      'Object Mode': '物件模式', 'Edit Mode': '編輯模式', Floor: '地板格線', Move: '移動', Rotate: '旋轉', Scale: '縮放'
    }
  }
};
