/*
 * ENGINE V1.0.0
 *
 * A WebGL-based 3D Viewer for threejs
 * http:/weigb.net
 *
 * Built on 2026-06-14T22:42:11
 *
 * todo
 * Copyright 2026, 
 *
 *
 */

# 迁移指南5.1.0-5.2.0

* 对应BOS版本5.2
* 对应ENGINE服务端1.21.0

## 新增

* Fire类火焰效果相关接口

> > setDirection 设置火焰的方向
>
>> setSpeed 设置火焰的速度
>
>> setFireColor 设置火焰的颜色
>
>> setSmokeColor 设置火焰的烟雾部分的颜色

* Smoke类烟雾效果相关接口

> > setDirection 设置烟雾的方向
>
>> setSpeed 设置烟雾的速度
>
>> setColor 设置烟雾的颜色

* Simulator类路径运动相关接口

> > elementsTrackSimulator 设置多个元素的反复运动动画

* 曲线动画模拟类

> Engine.Plugins.Animation.CurveAnimation

* RoadNetManager

> stopRoam 停止最短路径漫游

## 变更

* 外部元素相关的功能

> > elementsRotate 支持外部元素旋转轴旋转
>
>> translateComponentByKey 支持外部元素平移
>
>> rotateComponentByKey 支持外部元素旋转
>
>> scaleComponentByKey 支持外部元素缩放
>
>> componentCenterFromKey 支持外部元素获取中心点

# 迁移指南5.0.0-5.1.0

* 对应BOS版本5.1
* 对应ENGINE服务端1.20.0

## 新增

* 元素旋转相关接口

> > rotateMatrixFromAxes 根据旋转轴获取旋转矩阵
>
>> elementsRotate 元素旋转
>
>> componentCenterFromKey 根据元素key获取元素的中心点

* 设置矩阵接口

> > setComponentMatrix 设置元素的矩阵

## 变更

* cloneComponentByKey 克隆元素接口

> > 从5.1.0版本开始，第二个参数无效，克隆出来的元素（一个原生的THREE.Mesh对象）不会自动添加到场景中。

# BOS2D

## 新增

* 布局显示功能
* 图层颜色显示功能

# 迁移指南4.20.0-5.0.0

* 对应BOS版本5.0
* 对应ENGINE服务端1.19.0

## 修复

* 修复unloadCompomemts方法拼写错误的问题，修正为unloadElements

## 变更

### 常量

* standardView常量更名为EnumStandardView，内容不变
* GlobalData.logarithmicDepthBuffer.调整为GlobalData.EnableLogarithmicDepthBuffer

## UI

* 启用了全新的UI设计风格，同时针对小屏幕触摸设备单独优化

## 移除

* 从5.0.0版本开始，不再提供BIMWINNER前缀的文件，如果要使用之前的版本，可以访问4.20.0目录。
* 从5.0.0版本开始，Engine、BOS2D只提供js文件，对应的UI很交互请使用ENGINEUI.js和BOS2DUI.js
* 暂时移除高亮轮廓线功能

# 迁移指南4.19.0-4.20.0

* 对应BOS版本4.4
* 对应ENGINE服务端1.18.0

## 新增

* 阴影自定义接口

> > 设置阴影属性 viewer3D.setShadowAttributes()

* 重置阴影属性，恢复默认状态

> > 重置阴影属性 viewer3D.resetShadowAttributes()

* 元素吸附相关接口

> > 初始化吸附控件接口 viewer3D.initAdsorbControl();
> > 开启吸附功能 viewer3D.enableAdsorbControl(true);

* 设备组装模拟类

> > 见ENGINE.Plugins.Assemble

* 元素孔洞功能（依赖服务端）

> > 见ENGINE.Plugins.HolesAnalysis

* 视频融合功能
  > > Engine.ProjectorLight

* 获取半透明(冻结)的元素 getTransparentComponentList

* 添加、移除THREE.Object3D的方法

> > addToRootScene
> > removeFromRootScene
>

* 获取半透明（冻结）的元素列表 getTransparentComponentList
* 获取不可见的元素列表 getInvisibleComponentList
* 获取失活的元素列表 getInactivatedComponentList

* Engine.GlobalData.EnableZoomToComponentByDClick 是否允许双击时聚焦到元素

## 调整

* 支持吸附功能

> > 对元素进行平移操作 translateComponentByKey
> > 对元素进行缩放操作 scaleComponentByKey
> > 对元素进行旋转操作 rotateComponentByKey

* 修复书写错误 unloadCompomemts更正为unloadElements

* mark类的viewer 参数需要是ENGINE.Viewer的实例

## UI调整

* 新增自定义右键菜单的功能和对应的文档

* 新增智能搜索（依赖服务端）
* 调整常规搜索（依赖服务端）
* 导出元素二维码功能（依赖服务端）
* 显示房间功能
* 数据集树透明控制功能

# 迁移指南4.18.0-4.19.0

## 新增

* 元素闪烁和取消接口：

> > setBlinkByElementIds
>
>> closeBlinkByElementIds
>
>> clearBlinkList

* 新增旋转中心提示图标

* 获取元素间最小距离接口 getMinDistanceByElementId

* 喷水效果

* 爆炸效果

* 烟雾效果

* 设置、获取变换控制器的大小

> > getComponentTransformControlSize
>
>> setComponentTransformControlSize

## 调整

* 鼠标按下的旋转模式

## UI调整

* 路径漫游功能

# 迁移指南4.17.0-4.18.0

# Engine

## 新增

* pickByPoint：根据屏幕坐标点，模拟点击操作得到选中元素
* GlobalData.MultipleSelectElements 在按下ctrl键时，是否允许元素的多选
* resetComponentMatrix 重置元素的矩阵到数据集加载的初始状态
* 补充世界坐标和数据集局部坐标的转换方法

> > getWorldPositionFromLocalPositionByDataSetKey
> > getLocalPositionFromWorldPositionByDataSetKey
> > getWorldPositionListFromLocalPositionListByDataSetKey
> > getLocalPositionListFromWorldPositionListByDataSetKey
> > getWorldPositionArrayFromLocalPositionArrayByDataSetKey
> > getLocalPositionArrayFromWorldPositionArrayByDataSetKey

## 调整

* getDataSetFloorMapsByKey接口调整
* 元素变换方法新增参数:

> > translateComponentByKey
>
> > scaleComponentByKey
>
> > rotateComponentByKey

* 数据集透明接口补充新的参数
* 改造ajax对象，支持promise语法
* 调整路网管理器
* 二维图纸线宽缩小25%

## UI调整

* 漫游编辑器帧编辑功能

# 迁移指南4.16.0-4.17.0

# Engine

## 新增

* 快照图片下载
* 批注图片下载
* 自由漫游的视角跟随功能
* 自由漫游的视角俯仰锁定功能
* 热力图功能

> > 二维热力图
> > 三维山峰热力图
> > 三维球形热力图
> > 三维球形辐射热力图

* 箭头模拟功能
* 材质替换接口

## 移除

* 批注更新功能
* 快照更新功能

## UI调整

* 漫游帧编辑功能
* 数据集树中族、部件展示功能

# BOS2D
##UI
* UI调整为用React实现
* 使用新UI需要引入新的js和css文件
* js文件目录static/UI/latest/BOS2DUI.js
* css文件目录static/UI/latest/BOS2DUI.css
* 注意：BOS2DUI.js文件需要在BOS2D.min.js文件之前引入
* 新增批注功能

###示例

```html

<head>
    <link rel="stylesheet" type="text/css" href="BOS2DUI.min.css">
</head>
<body>
<!-- 要先引入UI的script，再引入viewer3D的script-->
<script type="text/javascript" src="BOS2DUI.min.js"></script>
<script src="BOS2D.min.js"></script>

<script>
    const option = {
        host: "http://engine.weigb.com",
        viewport: "viewport2D"
    };
    const viewer2D = new BOS2D.Viewer2D(option);
    viewer2D.addView("xxx", "xxx");
    // 以下两个参数都是必选的
    window.bos2dui = new BOS2DUI({
        viewer2D,
        BOS2D
    });
</script>
</body>
```

# 迁移指南4.15.0-4.16.0
## 新增
* 光照阴影相关接口

> > 设置是否开启场景中的阴影效果 enableShadow
> > 更新场景中的阴影效果 updateShadowLight
> > 设置产生阴影的灯光的方向 setShadowLightDir
> > 获取当前产生阴影的灯光的方向 getShadowLightDir
> > 根据太阳高度角和太阳方位角获取光照方向 getLightDirFromAltitudeAndAzimuth

* 添加显示fps和关闭fps的接口

> > 显示fps showFPS
> > 关闭fps hideFPS

* 新增噪波纹理支持
* 测量吸附功能性能优化
* Engine.THREE允许扩展
* 调整视图控制器，匹配revit软件
* 快照、场景状态相关

> > 获取场景的状态 getSceneState
> > 还原场景的状态 setSceneState
> > 获取场景截图 getScreenShot

## UI调整
* 新增小地图功能
* 新增数据集信息统计
* 新增元素查找功能
* 新增阴影效果开关
* 新增阴影效果选择位置时间功能
* 新增5种天空盒效果
* 新增专业树
* 曝光调整功能修改为滑块方式

# 迁移指南4.14.0-4.15.0
* 全局变量：默认不显示的元素类型，DefaultInvisibleComponentType中添加"OST_Rooms"类型，用来处理不同语言环境的revit软件导出的房间数据,从4.15.0之后的版本，请使用OST_Rooms关键字来处理revit软件导出的数据
# 迁移指南4.13.0-4.14.0
* BOS2D提供了相关文档，在对应版本js文件的同一个目录下，文件名BOS2D.md
* 调整显示效果，现在显示效果更接近建模软件
* 从4.14.0版本开始支持数据集的分步加载（分步加载会强制开启合并模式，并且含有分步加载数据的数据集，只会使用改模式）。  
* IfcOpeningElement类型的元素的缺省材质透明度改为0.1

# 迁移指南4.12.0-4.13.0

* 调整命名空间，BIMWINNER命名空间将在4.15.0版本移除
  > > BIMWINNER.ENGINE调整为 Engine

  > > BIMWINNER.BOS2D调整为 BOS2D

* 创建ENGINEUI对象时，参数中的BIMWNNER修改为ENGINE
* 从4.13.0版本开始，接口文档和对应的js和css文件在同一个目录下，请到对应的目录获取。

# 迁移指南4.11.0-4.12.0
* planeMark中的add的参数重新说明，url调整为URL

# 迁移指南4.10.0-4.11.0
这个版本更改了打包方式，现在可以完全作为模块使用。例如ES6语法中的import。

## THREEjs依赖
threejs依赖现在限制在库的内部，不会污染window对象，如果想使用THREE对象，请访问BIMWINNER.Engine.THREE

## UI

1. 初始化方式变更
2. 全新的UI样式，并与核心viewer3D库隔离，可以单独使用
3. snapshot除了load的行为与add重复外，其余的调用方式和行为没有变化
4. mark的核心库仍然在viewer3D内部，因此控制方法不变。但是事件监听由新UI负责，因此listener要加在新UI上。
5. 针对ios safari出现bounce effect，如需屏蔽，可以在根据项目实际情况参考 [这个方案](https://www.bram.us/2016/05/02/prevent-overscroll-bounce-in-ios-mobilesafari-pure-css/)

### 初始化UI

```html

<head>
    <link rel="stylesheet" type="text/css" href="ENGINEUI.xxx.min.css">
</head>
<body>
<!-- 要先引入viewer3D的script，再引入UI的script -->
<script src="Engine.min.js"></script>
<script type="text/javascript" src="ENGINEUI.xxx.min.js"></script>
<script>
    const option = {
        host: "http://engine.weigb.com",
        viewport: "viewport"
    };
    const viewer3D = new Engine.Viewer(option);
    viewer3D.addView("xxx", "xxx");
    // 以下两个参数都是必选的
    const engineui = new ENGINEUI({
        viewer3D: viewer3D,
        BIMWINNER: BIMWINNER
    });
</script>
</body>
```
### 变更
* 提供了基于React的全新UI实现。
* 提供了参数设置面板
* 提供了结构树
* 测量结果显示样式变更

### 批注功能
基于svg重构批注功能

##功能变更
* 测量模块中新增了角度测量、测量校准、面积测量、测量设置功能。

# 迁移指南4.9.0-4.10.0
* 操作元素的ById方法将逐步废弃，请谨慎使用。
# 迁移指南4.8.0-4.9.0
* 新增了元素矩阵变化的操作功能和fbx数据集的骨骼动画显示功能。

# 迁移指南4.7.0-4.8.0
* 数据集级别的操作接口会覆盖元素级别的操作接口，使用时应特别注意。
* 数据集容器样式调整，请显式指定容器大小或调用resize方法

# 迁移指南4.6.0-4.7.0
* 推荐使用***byKey的方法
* 原设置透明度现在和设置颜色在同一个方法，作为设置颜色的第三（byKey）或第四（byId）个参数
* 新的元素透明（冻结、透视）：透明程度通过接口设置，被透明的元素无法选中
* rvt数据集需要使用rvt导出工具的3.0.0版本以上导出并重新解析
* 重命名getHighlightElementsId为getHighlightElementsKey
* SpriteMark的add方法所需参数中的图片地址URL参数更改为url
*


# 初始化

## html页面
```html
<div id="viewport" style="width: 1000px; height: 800px;"></div>
```
 
## 引入js
```html
<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>
```
   
## 编写初始化代码
```javascript
var option = {host: "http://engine.weigb.com", viewport: "viewport"};//生产环境
var viewer3D = new Engine.Viewer(option);
```

## 加载数据集
```javascript
var dataSetId = "M1533287194038";
var projectKey = "yingjia_engine";//生产环境
viewer3D.addView(dataSetId, projectKey);
```


# 常量和全局变量

位于：Engine.**

## GlobalData

全局数据，可修改

| 名称    | 说明                                                             | 类型       | 默认| 示例  |
| ----- |----------------------------------------------------------------| -------- | ---- | ------------- |
| UserControlView | 用户控制初始视角                                                       | 布尔值 boolean | false    | false |
| EnableClippingCaps | 是否允许切面补面                                                       | 布尔值 boolean | true    | true |
| EnableTextureLoading | 是否允许使用纹理                                                       | 布尔值 boolean | true    | true |
| EnableTransformAoMap | aomap 是否受矩阵影响                                                  | 布尔值 boolean | true    | true |
| DisableAntialias | 禁用抗锯齿                                                          | 布尔值 boolean | false    | true |
| EnableZoomToComponentByDClick | 是否允许双击时聚焦到元素                                                   | 布尔值 boolean | true    | true |
| SelectionColor | 元素选中时材质                                                        | 对象 object | {color: 0x3fad00, side: THREE.DoubleSide  | {color: 0x00ff00, side: THREE.DoubleSide |
| DisableAntialias | 抗锯齿                                                            | 布尔值 boolean | true    | false |
| AutoMergeComponent | 自动合并元素                                                         | 布尔值 boolean | true    | false |
| AutoMergeComponentCount | 自动合并元素的数量阈值                                                    | 数值 number | 10000    | 200 |
| EnableViewController | 是否显示视图控制器(在初始化Viewer模块前更改才能生效)                                 | 布尔值 boolean | true    | false |
| Hover | 鼠标覆盖元素时显示差异                                                    | 布尔值 boolean | false    | false |
| EnableHitDetection | 是否启用碰撞检测                                                       | 布尔值 boolean | false    | false |
| EnableSelectionOutline | 是否开启选择轮廓线                                                      | 布尔值 boolean | false    | false |
| EnableSelectionByTranslucent | 是否开启透明时可选中                                                     | 布尔值 boolean | false    | false |
| EnableSelectionBoundingBox | 是否开启选中时显示包围盒                                                   | 布尔值 boolean | false    | false |
| EnableAnimation | 是否允许fbx动画                                                      | 布尔值 boolean | true    | false |
| LoadComponentOnDemand | 是否由用户指定加载元素                                                    | 布尔值 boolean | false    | true |
| EnableLogarithmicDepthBuffer | 是否使用对数缓冲区                                                      | 布尔值 boolean | false    | true |
| notDepthWriteByTransparent | 当元素透明时禁用写入深度                                                   | 布尔值 boolean | false    | true |
| ConstraintZoom | 是否启用缩放阈值控制                                                     | 布尔值 boolean | false    | true |
| geometricErrorThresholdValue | 几何误差阈值,大于该值时加载元素，小于时隐藏元素（3Dtile数据集适用）                           | 数值 number | 100    | 80 |
| MaximumAvailableMemory | 最大可用内存，当实际内存大于该值时，将尝试卸载不可见的元素（3Dtiles数据集适用）                     | 布尔值 boolean | false    | true |
| PickingEffect | 是否启用新的拾取效果，如果启用，将会覆盖 EnableSelectionOutline 设置                 | 布尔值 boolean | true    | true |
| loadBatch | 是否启用批量加载,如果场景中只有批量数据，那么该设置无效                                   | 布尔值 boolean | true    | false |
| alphaTest | alphaMap的alpha测试，不透明度大于该值才会显示                                  | 数值 Number 值域0-1 | 0.5    | 0.2 |
| EnableCreateMiniMap | 是否在前端生成小地图，从4.18.0版本开始默认为false，小地图生成由服务端进行                     | 布尔值 boolean | false   | true |
| MultipleSelectElements | 在按下ctrl键时，是否允许元素的多选                                            | 布尔值 boolean | true   | false|
| ContinueRender | 持续渲染，自动更新画布内容，适用于视频融合等需要持续渲染的情况。开启后会增加能耗                       | 布尔值 boolean | false   | false|
| KeepViewState | 保持视角不变，当加载多个数据集，希望后加载的数据集不影响调整好的视角时开启                            | 布尔值 boolean | false   | false|
| usePack | 使用启动数据包模式（需要服务端数据支持）加载数据集，对于大部分数据集，启动后能加快加载速度、减少资源占用。需要在数据集加载之前设置 | 布尔值 boolean | false   | false|
| enableOcclusion | 对于启动数据包模式加载的数据集，是否开启遮挡剔除优化，对于部分数据集，可以提高渲染性能                      | 布尔值 boolean | false   | false|
| NotCameraCenterRotatesWhenInTheDataSetBox | 在触摸设备上旋转时，不以相机中心为轴旋转  | 布尔值 boolean | false   | false|

## CAMERATYPE

相机类型 静态

* CAMERATYPE.ORTHOGRAPHIC 正交相机
* CAMERATYPE.PERSPECTIVE 透视相机

## IDENTITYMATRIX4

单位矩阵4*4 静态

## IDENTITYMATRIX3

单位矩阵3*3 静态

## DefaultInvisibleComponentType

默认不显示的元素类型 可修改

* IfcOpeningElement
* IfcSpace
* OST_Rooms //适配不同语言的revit软件
* "房间"

## EnumStandardView

标准视角 静态

//6个面

* Top
* Bottom
* Front
* Back
* Right
* Left

8个顶点

* TopFrontRight
* TopFrontLeft
* TopBackRight
* TopBackLeft
* BottomFrontRight
* BottomFrontLeft
* BottomBackRight
* BottomBackLeft

12条棱

* TopFront
* TopBack
* TopRight
* TopLeft
* BottomFront
* BottomBack
* BottomRight
* BottomLeft
* FrontRight
* FrontLeft
* BackRight
* BackLeft

## EVENTS

事件 静态 数据集相关事件

* ERROR 发生错误
* ON_LOAD_START 开始加载, 订阅的参数：{type:ON_LOAD_START,dataSetId:String}
* ON_LOAD_PROGRESS 加载进度通知, 订阅的参数：{type:ON_LOAD_PROGRESS，progress:Number,dataSetId:String}

* ON_LOAD_COMPLETE 加载完成, 订阅的参数：{type:ON_LOAD_COMPLETE,dataSetId:String}
* ON_UNLOAD_COMPLETE 卸载完成, 订阅的参数：{type:ON_UNLOAD_COMPLETE,dataSetId:String}
* ON_LOAD_EMPTY_SCENE 加载了空场景,
* ON_LOAD_CONFIG_FINISH 数据集配置加载完成,
* ON_LOAD_INVALID_SCENE 加载了非法场景,

* ON_NETWORK_ERROR 网络错误,
* ACCOUNT_NO_EXIST 无法获取用户,
* NO_PERMISSION 没有权限,
* ON_LOAD_ERROR 加载错误,

* ON_SELECTION_CHANGED 选中发生变更,
* ON_RECTPICK_ADD 框选添加,
* ON_RECTPICK_REMOVE 框选移除,

* ON_CLICK_PICK 点击拾取, 订阅的参数：{type:ON_CLICK_PICK,event: Object,doubleClick: Boolean,canvasPos: Object,intersectInfo:
  Object}
* ON_HOVER_PICK 悬停拾取, 订阅的参数：{type:ON_CLICK_PICK,event: Object,canvasPos: Object,intersectInfo: Object}
* ON_MEASURE_PICK 测量点击,
* ON_SELECTION_FAILED 拾取失败,
* ON_CLIP_HOVER 剖切悬停,
* ON_HOVER_SNAP 剖切填充悬停,
* ON_CLIP_MOUSE_MOVE 剖切鼠标移动,
* ON_CLIP_MOUSE_DOWN 剖切鼠标按下,
* ON_CAMERA_HEIGHT_CHANGED 漫游人物高度变更,
* ON_CAMERA_CHANGED_AND_RENDERED 相机改变并且渲染完成,
* ON_MODEL_MATRIX_CHANGED 数据集矩阵发生变化,


* ON_DATABASE_OPEN 数据库打开, 订阅的参数：{type:ON_DATABASE_OPEN}
* ON_DATABASE_CLOSE 数据库关闭, 订阅的参数：{type:ON_DATABASE_CLOSE}
* ON_DATABASE_ADD 添加数据,
* ON_DATABASE_DELETE 删除数据,
* ON_DATABASE_CLERA 清理数据,
* ON_DATABASE_EEEOR 数据库错误, 订阅的参数：{type:ON_DATABASE_EEEOR}
* ON_CLIP_HOVER 剖切覆盖,
* ON_CLIP_MOUSE_MOVE 剖切鼠标移动,
* ON_CLIP_MOUSE_DOWN 剖切鼠标按下,

* BEFORE_RESETSCENE 场景重置之前， 订阅的参数：{type:BEFORE_RESETSCENE,data:Object},data是场景重置的参数，无参数则重置全部
* AFTER_RESETSCENE: 场景重置之后 订阅的参数：{type:AFTER_RESETSCENE,data:Object},data是场景重置的参数，无参数则重置全部

* ON_MAP_CREATED 地图被创建
* ON_MAP_LOAD_ALL 地图加载完成

相机相关事件

* ON_CAMERA_CHANGE 视角、相机变更, 订阅的参数：{type:ON_CAMERA_CHANGE，camera:Engine.Camera}

控制相关事件

* ON_CONTROL_ENTER 进入控制模式, 订阅的参数：{type:ON_CONTROL_ENTER,name:String}
* ON_CONTROL_EXIST 退出控制模式, 订阅的参数：{type:ON_CONTROL_EXIST,name:String}
* ON_POINTERLOCK_EXIST 退出自由漫游的沉浸控制模式, 订阅的参数：{type:ON_POINTERLOCK_EXIST,name:String}
* ON_CONTROL_BEGIN 控制开始, 订阅的参数：{type:ON_CONTROL_BEGIN,name:String,control:String}
* ON_CONTROL_END 控制结束, 订阅的参数：{type:ON_CONTROL_END,name:String,control:String}
* ON_CONTROL_MOUSEMOVE 发生鼠标移动, 订阅的参数：{type:ON_CONTROL_MOUSEMOVE,name:String,control:String}
* ON_CONTROL_ZOOM 发生缩放, 订阅的参数：{type:ON_CONTROL_ZOOM}
* ON_CONTROL_PANING 发生平移, 订阅的参数：{type:ON_CONTROL_PANING}
* ON_CONTROL_ROTATING 发生旋转, 订阅的参数：{type:ON_CONTROL_ROTATING}
* ON_CONTROL_WALKING 发生漫游移动, 订阅的参数：{type:ON_CONTROL_WALKING}
* ON_CONTROL_UPDATEUI UI需要更新,
* ON_CONTROL_KEYDOWN 键盘按下,
* ON_CONTROL_KEYUP 键盘抬起
* ON_CAMERA_ANIMATION_UPDATE 相机动画更新 订阅的参数：{type:ON_CAMERA_ANIMATION_UPDATE}

标签聚合相关事件

* ON_AGGREGATE_ONCLICK 聚合标签鼠标点击事件
* ON_AGGREGATE_HOVER 聚合标签鼠标hover事件

## RENDEREVENTS

渲染相关事件

* WEBGL_CONTEXT_LOST webgl上下文丢失
* WEBGL_CONTEXT_RESTORED webgl上下文恢复
* PRE_RENDER:准备渲染,
* RENDER: 渲染,
* FINISH_RENDER: 完成渲染

## LOADERROREVENTS
从5.5起，该对象和EVENT对象保持一致。加载发生错误时，统一触发ON_LOAD_ERROR事件。事件的具体错误原因保存在event.errorType，这里的值对应以下具体错误事件类型。
加载出错的详细事件

* LOAD_COMPONENT_ERROR: 加载元素出错,
* LOAD_MATERIAL_ERROR: 加载材质出错,
* LOAD_GEOMETRY_ERROR: 加载几何出错,
* LOAD_TEXTURE_ERROR: 加载纹理出错,
* PARSEFAILE: 数据集解析失败,
* PARSING: 数据集解析中,
* LOAD_ERROR: 加载出现错误,
* SCENE_NOT_CLOSE: 场景包没有闭合,
* SCENE_NOTHING_TO_LOAD: 场景中没有可加载的内容,

* LOAD_SCENE_ERROR: 加载场景出现错误,

## EnumRenderType

渲染事件类型枚举

* RENDER: 渲染
* RENDER_FINISHED: 渲染完成
* RESIZE: 尺寸变更

## RotatePivotMode

旋转模式控制 静态

* MOUSEPOINT 绕鼠标按下位置对应的元素旋转
* SELECTION 绕选中的元素旋转
* CENTER 绕场景中心旋转
* CAMERA 绕相机旋转

## ControlMode

控制模式 静态

* ORBIT 自由旋转模式
* PICK 单选模式
* PAN 平移模式
* ZOOM 缩放模式
* WALK 漫游模式

## ToolMode

工具控制模式 静态

* PICK_BY_RECT 框选模式
* ZOOM_BY_RECT 框选缩放模式
* CLIP_BY_BOX 盒切模式
* CLIP_FILL 自由剖切,
* PICK_BY_MEASURE: 测量模式
* COMPONENT_TRANSFORM 元素变换模式

## DrawingStyle

元素绘制的模式

* SHADING: 单面片模式,
* BOARDLINE: 单边界、轮廓模式,
* SHADINGWITHLINE: 面片+边界模式

## EnumLengthUnits

数据集、场景单位

* Centimeter: "cm",
* Decimetre: "dm",
* Meter: "m",
* Millimeter: "mm",
* Kilometer: "km"

## ControlConfig

控制配置（可修改）

| 名称    | 说明         | 类型       | 默认| 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| ReverseWheelDirection | 是否反转鼠标滚轮缩放方向 | 布尔值 boolean | false    | false |
| MovementSpeedRate | 运动速率 | 数值 number | 1  | 1.5 |
| WalkSpeedRate | 漫游速率 | 数值 number | 1    | 1.5 |
| RotatePivotMode | 旋转点模式 | 枚举 | RotatePivotMode.MOUSEPOINT    | 见RotatePivotMode |
| NoPan | 禁止平移 | 布尔值 boolean |  false    | false |
| NoRotate | 禁止旋转 | 布尔值 boolean | false    | false |
| NoZoom | 禁止缩放 | 布尔值 boolean | false    | false |
| NoKey | 禁止按键 | 布尔值 boolean | false    | false |


# 设备识别类 DeviceTest

位于：Engine.DeviceTest

## 方法

### isTouchDevice

该方法用来判断当前设备是不是触摸设备

| 返回值说明     | 类型           | 示例  |
| -------------- | -------------- | ----- |
| 是否是触摸设备 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断当前设备是不是触摸设备
 * @function isTouchDevice
 * @return  {boolean}  返回检测结果
 */

var isTouchDevice = Engine.DeviceTest.isTouchDevice();
```

### isBrowser

该方法用来判断运行环境是不是浏览器

| 返回值说明   | 类型           | 示例  |
| ------------ | -------------- | ----- |
| 是不是浏览器 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是浏览器
 * @function isBrowser
 * @return  {boolean}  返回检测结果
 */

var isBrowser = Engine.DeviceTest.isBrowser();
```

### isIOSDevice

该方法用来判断运行环境是不是 ios 系统

| 返回值说明      | 类型           | 示例  |
| --------------- | -------------- | ----- |
| 是不是 ios 系统 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是ios系统
 * @function isIOSDevice
 * @return  {boolean}  返回检测结果
 */

var isIOSDevice = Engine.DeviceTest.isIOSDevice();
```

### isAndroidDevice

该方法用来判断运行环境是不是安卓系统

| 返回值说明     | 类型           | 示例  |
| -------------- | -------------- | ----- |
| 是不是安卓系统 | 布尔值 boolean | false |

调用方式：

```js
/**
 * 该方法用来判断运行环境是不是安卓系统
 * @function isAndroidDevice
 * @return  {boolean}  返回检测结果
 */

var isAndroidDevice = Engine.DeviceTest.isAndroidDevice();
```

### getAndroidVersion

该方法用来获取安卓设备的系统版本

| 参数名称 | 说明       | 类型          | 是否必须 | 示例                                                                                                                  |
| -------- | ---------- | ------------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| ua       | user agent | 字符串 string | 否       | "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/61.0.3163.100 Safari/537.36" |

| 返回值说明   | 类型        | 示例         |
| ------------ | ----------- | ------------ |
| 安卓设备版本 | 数字 number | 4.4 或 false |

调用方式：

```javascript
/**
 * 该方法用来获取安卓设备的系统版本
 * @function getAndroidVersion
 * @return  {string}  返回检测结果    e.g. 4.4, 5.0...或者 false
 */

var version = Engine.DeviceTest.getAndroidVersion();
```

### isMac

该方法用来判断运行环境是不是 mac 操作系统

| 返回值说明          | 类型           | 示例  |
| ------------------- | -------------- | ----- |
| 是不是 mac 操作系统 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是mac 操作系统
 * @function isMac
 * @return  {boolean}  返回检测结果
 */

var isMac = Engine.DeviceTest.isMac();
```

### isWindows

该方法用来判断运行环境是不是 windows 操作系统

| 返回值说明              | 类型           | 示例  |
| ----------------------- | -------------- | ----- |
| 是不是 Windows 操作系统 | 布尔值 boolean | false |

调用方式：

```js
/**
 * 该方法用来判断运行环境是不是windows 操作系统
 * @function isWindows
 * @return  {boolean}  返回检测结果
 */

var isWindows = Engine.DeviceTest.isWindows();
```

### isMobileDevice

该方法用来判断运行环境是不是移动设备

| 返回值说明     | 类型           | 示例  |
| -------------- | -------------- | ----- |
| 是不是移动设备 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是移动设备
 * @function isMobileDevice
 * @return  {boolean}  返回检测结果
 */

var isMobileDevice = Engine.DeviceTest.isMobileDevice();
```

### isIE11

该方法用来判断运行环境是不是 ie11

| 返回值说明         | 类型           | 示例  |
| ------------------ | -------------- | ----- |
| 是否是 ie11 浏览器 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是ie11
 * @function isIE11
 * @return  {boolean}  返回检测结果
 */

var isIE11 = Engine.DeviceTest.isIE11();
```

### isSafari

该方法用来判断运行环境是不是 Safari 浏览器

| 返回值说明           | 类型           | 示例  |
| -------------------- | -------------- | ----- |
| 是不是 Safari 浏览器 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是Safari浏览器
 * @function isSafari
 * @return  {boolean}  返回检测结果
 */

var isSafari = Engine.DeviceTest.isSafari();
```

### isFirefox

该方法用来判断运行环境是不是 Firefox 浏览器

| 返回值说明            | 类型           | 示例  |
| --------------------- | -------------- | ----- |
| 是不是 Firefox 浏览器 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是Firefox浏览器
 * @function isFirefox
 * @return  {boolean}  返回检测结果
 */

var isFirefox = Engine.DeviceTest.isFirefox();
```

### isChrome

该方法用来判断运行环境是不是 Chrome 浏览器

| 返回值说明           | 类型           | 示例  |
| -------------------- | -------------- | ----- |
| 是不是 Chrome 浏览器 | 布尔值 boolean | false |

调用方式：

```javascript
/**
 * 该方法用来判断运行环境是不是Chrome浏览器
 * @function isChrome
 * @return  {boolean}  返回检测结果
 */

var isChrome = Engine.DeviceTest.isChrome();
```

### detectWebGL

检测 webgl 是否可用

| 返回值说明     | 类型           | 示例 |
| -------------- | -------------- | ---- |
| webgl 是否可用 | number boolean | 1    |

调用方式：

```javascript
/**
 * 检测webgl是否可用.
 * @function  detectWebGL
 * @return { number } -1 不支持,
 *                    0 有缺陷
 *                    1 可用
 */

var detectWebGL = Engine.DeviceTest.detectWebGL();
```


# 全屏操作类

位于：Engine.FullScreen

## 方法

### fullScreen

将给定的 dom 元素设置为全屏状态

| 名称    | 说明                    | 类型             | 是否必须 | 示例          |
| ------- | ----------------------- | ---------------- | -------- | ------------- |
| element | 将要全屏显示的 dom 对象 | dom 元素 element | 是       | \<div>\</div> |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 是否全屏成功 | 布尔值 boolean | true |

调用方式：

```html
<body>
	<div id="MyDiv"></div>
</body>
```

```javascript
/**
 * 该方法用来将指定的DOM元素设置为全屏状态，
 * @function fullScreen
 * @param element {element}  DOM元素
 */

var element = document.getElementById("MyDiv");
var state = Engine.FullScreen.fullScreen(element); //state=true or false
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 全屏操作 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/fullScreen`)" href="">去体验</a> |

### exitFullScreen

该方法用来退出全屏状态

调用方式：

```javascript
/**
 * 该方法用来退出全屏
 * @function exitFullScreen
 */

Engine.FullScreen.exitFullScreen();
```

### onFullScreenChanged

该方法用来在全屏状态发生改变是触发回调函数(对于浏览器中按 F11 的情况无效)

| 名称     | 说明                                 | 类型          | 是否必须 | 示例         |
| -------- | ------------------------------------ | ------------- | -------- | ------------ |
| callback | 全屏状态发生改变时候要进行的回调函数 | 函数 function | 是       | function(){} |

调用方式：

```javascript
/**
 * 该方法用来在全屏状态发生改变是触发回调函数(对于浏览器中按F11的情况无效)
 * @function onFullScreenChanged
 * @param callback {function}  状态发生变化之后进行的回调函数
 */

Engine.FullScreen.onFullScreenChanged(function () {
	console.log("状态改变");
});
```

### inFullScreen

判断当前是否处在全屏状态

| 返回值说明       | 类型           | 示例 |
| ---------------- | -------------- | ---- |
| 是否处于全屏状态 | 布尔值 boolean | true |

调用方式：

```javascript
/**
 * 该方法用来判断是否处于全屏 (对于浏览器中按F11的情况无效)
 * @function inFullScreen
 */

var state = Engine.FullScreen.inFullScreen(); //state=true or false
```

### findFullScreenElement

该方法用来返回当前被全屏的元素，如果没有元素处于全屏状态，那么返回 undefined

| 返回值说明       | 类型             | 示例          |
| ---------------- | ---------------- | ------------- |
| 当前被全屏的元素 | dom 元素 element | \<div>\</div> |

调用方式：

```javascript
/**
该方法用来返回当前被全屏的元素
@function findFullScreenElement
*/

var element = Engine.FullScreen.findFullScreenElement(); //element=dom or undefined
```

### isFullScreenAvailable

该方法用来返回指定的 DOM 元素可用的全屏方法

| 名称    | 说明                    | 类型             | 是否必须 | 示例          |
| ------- | ----------------------- | ---------------- | -------- | ------------- |
| element | 将要全屏显示的 dom 对象 | dom 元素 element | 是       | \<div>\</div> |

| 返回值说明 | 类型          | 示例         |
| ---------- | ------------- | ------------ |
| 全屏方法   | 函数 function | function(){} |

调用方式：

```html
<body>
	<div id="MyDiv"></div>
</body>
```

```javascript
/**
 * 该方法用来返回指定的DOM元素可用的全屏方法，
 * @function isFullScreenAvailable
 * @param element {element}  DOM元素
 */
var element = document.getElementById("MyDiv");
var state = Engine.FullScreen.isFullScreenAvailable(element);
```


# 日志记录器

位于：Engine.logger

## 属性

### level

日志记录的等级

## 方法

### setLevel

设置日志的记录等级

| 名称  | 说明     | 类型            | 是否必须 | 示例                |
| ----- | -------- | --------------- | -------- | ------------------- |
| level | 日志等级 | 枚举常量 number | 是       | Engine.LogLevels.LOG |

调用方式：

```javascript
/**
 * 设置日志的记录等级
 * @function setLevel
 * @param {number} level  日志等级
 */
Engine.logger.setLevel(Engine.LogLevels.LOG);
```

## 相关属性

### LogLevels

日志级别，位于 Engine.LogLevels

```javascript
/**
 * 日志级别。更高的数字意味着更详细的日志,
 * 例如，第3级，' info '，'warn'，或' error 日志将显示在控制台，但“debug”和“log”不会
 *
 * 定义等级:
 *  - debug: 低级的调试日志
 *  - performance: 低级的性能调试日志
 *  - log: 常见的,更高级的调试日志
 *  - info: 有用的运行时信息(即使对于正式环境)
 *  - warn: 潜在的问题;处理异常
 *  - error: 明确问题;未处理的异常
 * @readonly
 * @enum {number}
 */
Engine.LogLevels = {
	DEBUG: 6,
	PERFORMANCE: 5,
	LOG: 4,
	INFO: 3,
	WARNING: 2,
	ERROR: 1,
	NONE: 0,
};
```


# 事件分配器

位于：Engine.EventDispatcher

## 方法

### apply

为给定的对象添加事件调度器

| 名称   | 说明                   | 类型        | 是否必须 | 示例      |
| ------ | ---------------------- | ----------- | -------- | --------- |
| object | 要添加事件调度器的对象 | 对象 object | 是       | {a:0,b:1} |

调用方式：

```javascript
/**
 * 为给定的对象添加 事件调度器
 * @function apply
 * @param {object} object  要添加事件调度器的对象
 */
var object = { a: 0, b: 1 };
Engine.EventDispatcher.apply(object);
```

### addEventListener

添加一个事件监听

| 名称     | 说明       | 类型          | 是否必须 | 示例                       |
| -------- | ---------- | ------------- | -------- | -------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CLICK_PICK |
| listener | 监听的回调 | 方法 function | 是       | function(){}               |

调用方式：

```javascript
/**
 * 添加一个事件监听.
 * @function addEventListener
 * @param {(string | type)} type  监听的类型
 * @param {function} listener    监听的回调
 */
Engine.EventDispatcher.addEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
object.addEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
```

### removeEventListener

移除一个事件监听

| 名称     | 说明       | 类型          | 是否必须 | 示例                       |
| -------- | ---------- | ------------- | -------- | -------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CLICK_PICK |
| listener | 监听的回调 | 方法 function | 是       | function(){}               |

调用方式：

```javascript
/**
 * 移除一个事件监听.
 * @function removeEventListener
 * @param {(string | type)} type  监听的类型
 * @param {function} listener    监听的回调
 */
Engine.EventDispatcher.removeEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
object.removeEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
```

### removeAllEventListener

移除所有事件监听

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

调用方式：

```javascript
/**
 * 移除一个事件监听.
 * @function removeAllEventListener
 */
Engine.EventDispatcher.removeAllEventListener();
object.removeAllEventListener();
```

### hasEventListener

判断一个监听是否存在，如果指定的监听器已经存在，则返回 true，否则将返回 false。

| 名称     | 说明       | 类型          | 是否必须 | 示例                       |
| -------- | ---------- | ------------- | -------- | -------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CLICK_PICK |
| listener | 监听的回调 | 方法 function | 是       | function(){}               |

调用方式：

```javascript
/**
 * 判断一个监听是否存在，如果指定的监听器已经存在，则返回true，否则将返回false。
 * @function hasEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 */
Engine.EventDispatcher.hasEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
object.hasEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {});
```

### dispatchEvent

该方法用来触发事件。

| 名称  | 说明               | 类型                         | 是否必须 | 示例                                                                    |
| ----- | ------------------ | ---------------------------- | -------- | ----------------------------------------------------------------------- |
| event | 事件类型或事件对象 | 字符串 string 或 对象 obkect | 是       | Engine.EVENTS.ON_CLICK_PICK 或者 {type:Engine.EVENTS.ON_CLICK_PICK,add:{} |

调用方式：

```javascript
/**
 *  该方法用来触发事件
 * @function dispatchEvent
 * @param {(string | type)} event 事件类型
 */
Engine.EventDispatcher.dispatchEvent(Engine.EVENTS.ON_CLICK_PICK);
Engine.EventDispatcher.dispatchEvent({ type: Engine.EVENTS.ON_CLICK_PICK, add: {} });
object.dispatchEvent({ type: Engine.EVENTS.ON_CLICK_PICK, add: {} });
```


# 颜色类

位于：Engine.Color

## 类声明

表示一个颜色

示例

```javascript
//空构造函数-将默认为白色,不透明
var color = new Engine.Color();

//十六进制颜色
var color = new Engine.Color(0xff0000, 0.5);
//十六进制字符串颜色
var color = new Engine.Color("#ff0000", 0.5);
//RGB
var color = new Engine.Color(1, 0, 0, 1); //webgl用 0-1值域的颜色值
var color = new Engine.Color(255, 120, 0, 1); //css标准颜色，值域0-255

//RGB string
var color = new Engine.Color("rgb(255, 0, 0)");
var color = new Engine.Color("rgba(255, 0, 0,0.5)");
var color = new Engine.Color("rgb(50%, 10%, 0%)");
var color = new Engine.Color("rgba(100%, 0%, 0%,0.5)");

//W3C的SVG颜色关键词，即X11的颜色列表 https://www.w3.org/TR/css-color-3/#X11COLORS
//注意：颜色名称中无驼峰式命名
var color = new Engine.Color("red", 0.5);

//HSL 字符串
var color = new Engine.Color("hsl(0, 100%, 50%)", 0.5);
```

## 属性

### r

表示红色，值域 0-1 对应 css 规范中的 0-255

### g

表示绿色，值域 0-1 对应 css 规范中的 0-255

### b

表示蓝色，值域 0-1 对应 css 规范中的 0-255

### a

表示不透明度，值域 0-1 0 为完全透明，1 为完全不透明

### red

表示红色，值域 0-255 对应 css 规范中的 0-255

### green

表示绿色，值域 0-255 对应 css 规范中的 0-255

### blue

表示蓝色，值域 0-255 对应 css 规范中的 0-255

### alpha

表示不透明度，值域 0-1 0 为完全透明，1 为完全不透明

## 方法

### set

设置颜色

| 名称  | 说明     | 类型                        | 是否必须 | 示例                                    |
| ----- | -------- | --------------------------- | -------- | --------------------------------------- |
| value | 颜色值   | 字符串 string 或数字 Number | 是       | 0x00ff00 或 "#ff0000" 或 "rgb(255,0,0)" |
| alpha | 不透明度 | 数字 Number 值域 0-1        | 否       | 0.5                                     |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置颜色
 * @function set
 * @param {String/Number} value 颜色值 例如 0x00ff00 "#ff0000" "rgb(255,0,0)"
 * @param {Number} alpha 不透明度 1为完全不透明
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.set("#00ff00");
```

### setHex

设置 16 进制颜色

| 名称  | 说明     | 类型                 | 是否必须 | 示例     |
| ----- | -------- | -------------------- | -------- | -------- |
| value | 颜色值   | 数字 Number          | 是       | 0x00ff00 |
| alpha | 不透明度 | 数字 Number 值域 0-1 | 否       | 0.5      |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置16进制颜色
 * @function setHex
 * @param {Number} hex 颜色值 例如 0x00ff00
 * @param {Number} alpha 不透明度 1为完全不透明 默认为1
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.setHex(0x00ff00);
```

### setAlpha

设置不透明度

| 名称  | 说明     | 类型                 | 是否必须 | 示例 |
| ----- | -------- | -------------------- | -------- | ---- |
| alpha | 不透明度 | 数字 Number 值域 0-1 | 否       | 0.5  |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置不透明度
 * @function setAlpha
 * @param {Number} alpha 不透明度 1为完全不透明
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.setAlpha(0.5);
```

### setRGB

设置颜色

| 名称 | 说明     | 类型                 | 是否必须 | 示例 |
| ---- | -------- | -------------------- | -------- | ---- |
| r    | 红色值   | 数字 Number 值域 0-1 | 是       | 0.5  |
| g    | 绿色值   | 数字 Number 值域 0-1 | 是       | 0.5  |
| b    | 蓝色值   | 数字 Number 值域 0-1 | 是       | 0.5  |
| a    | 不透明度 | 数字 Number 值域 0-1 | 否       | 0.5  |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置颜色
 * @function setRGB
 * @param {float} r red值
 * @param {float} g gree值
 * @param {float} b blue值
 * @param {float} a alpha值 不透明度 1为完全不透明
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.setRGB(1, 1, 1, 0.5);
```

### setHSL

设置 hsl 格式的颜色

| 名称 | 说明     | 类型                 | 是否必须 | 示例 |
| ---- | -------- | -------------------- | -------- | ---- |
| h    | 色相值   | 数字 Number 值域 0-1 | 是       | 0.5  |
| s    | 饱和度值 | 数字 Number 值域 0-1 | 是       | 0.5  |
| l    | 亮度值   | 数字 Number 值域 0-1 | 是       | 0.5  |
| a    | 不透明度 | 数字 Number 值域 0-1 | 否       | 0.5  |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置hsl格式的颜色
 * @function setHSL
 * @param {float} h 色相值处于0到1之间
 * @param {float} s 饱和度值处于0到1之间。
 * @param {float} l 亮度值处于0到1之间
 * @param {float} a alpha值 不透明度 1为完全不透明
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.setHSL(0, 1, 0.5, 0.5);
```

### setStyle

设置颜色

| 名称  | 说明   | 类型                        | 是否必须 | 示例                                    |
| ----- | ------ | --------------------------- | -------- | --------------------------------------- |
| value | 颜色值 | 字符串 string 或数字 Number | 是       | 0x00ff00 或 "#ff0000" 或 "rgb(255,0,0)" |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 设置颜色
 * @function setStyle
 * @param {number/string} style 颜色值 例如 0x00ff00 "#ff0000" "rgb(255,0,0)"
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.setStyle("#00ff00");
```

### getHex

获取 16 进制的颜色值 （不含不透明度）

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明      | 类型   | 示例     |
| --------------- | ------ | -------- |
| 16 进制的颜色值 | Number | 0x00ff00 |

调用方式：

```javascript
/**
 * 获取 16进制的颜色值 （不含不透明度）
 * @function getHex
 * @return {Number} 16进制的颜色值
 **/
var color = new Engine.Color();
var hex = color.getHex();
```

### getHexString

获取字符串形式 16 进制的颜色值 （不含不透明度）

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明      | 类型   | 示例     |
| --------------- | ------ | -------- |
| 16 进制的颜色值 | String | "00ff00" |

调用方式：

```javascript
/**
 * 获取字符串形式 16进制的颜色值 （不含不透明度）
 * @function getHexString
 * @return {String} 16进制的颜色值（不含"#"）
 **/
var color = new Engine.Color();
var hex = color.getHexString();
```

### getHSL

获取 hsl 形式的颜色值

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明     | 类型   | 示例                  |
| -------------- | ------ | --------------------- |
| hsl 形式的对象 | String | {h: 0,s: 0,l: 0,a: 1} |

调用方式：

```javascript
/**
 * 获取hsl 形式的颜色值
 * @function getHSL
 * @return {Object} hsl形式的对象 例如{h: 0,s: 0,l: 0,a: 1}
 **/
var color = new Engine.Color();
var hsl = color.getHSL();
```

### getRGB

获取 rgb 形式的颜色值

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明       | 类型   | 示例             |
| ---------------- | ------ | ---------------- |
| rgb 形式的字符串 | String | "rgb(255, 0, 0)" |

调用方式：

```javascript
/**
 * 获取rgb形式的颜色值
 * @function getRGB
 * @return {String} rgb形式的字符串 例如 "rgb(255, 0, 0)"
 **/
var color = new Engine.Color();
var rgb = color.getRGB();
```

### getRGBA

获取 rgba 形式的颜色值

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明        | 类型   | 示例                  |
| ----------------- | ------ | --------------------- |
| rgba 形式的字符串 | String | "rgba(255, 0, 0,0.5)" |

调用方式：

```javascript
/**
 * 获取rgba形式的颜色值
 * @function getRGBA
 * @return {String} rgba形式的字符串 例如 "rgba(255, 0, 0,0.5)"
 **/
var color = new Engine.Color();
var rgba = color.getRGBA();
```

### getAlpha

获取不透明度

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 不透明度   | Number | 0.5  |

调用方式：

```javascript
/**
 * 获取不透明度
 * @function getAlpha
 * @return {Number} 不透明度 例如 0.5
 **/
var color = new Engine.Color();
var a = color.getAlpha();
```

### fromArray

设置颜色

| 名称   | 说明   | 类型        | 是否必须   | 示例        |
| ------ | ------ | ----------- | ---------- | ----------- |
| array  | 颜色值 | 数组 Array  | 是         | [1,1,1,0.5] |
| offset | 偏移值 | 数字 Number | 否 ,默认 0 | 1           |

| 返回值说明 | 类型  | 示例                    |
| ---------- | ----- | ----------------------- |
| 颜色对象   | Color | { r: 1,g: 1,b: 1,a: 1,} |

调用方式：

```javascript
/**
 * 从数组中设置颜色
 * @function fromArray
 * @param {Array} array 颜色数组，例如[1,1,1,0.5]
 * @param {Number} offset 偏移值 取值会从偏移值的下标开始，默认0
 * @return {Color} 颜色对象
 **/
var color = new Engine.Color();
color.fromArray([1, 1, 1, 0.5], 0);
```

### toArray

颜色保存到数组

| 名称   | 说明   | 类型        | 是否必须   | 示例        |
| ------ | ------ | ----------- | ---------- | ----------- |
| array  | 颜色值 | 数组 Array  | 否         | [1,1,1,0.5] |
| offset | 偏移值 | 数字 Number | 否 ,默认 0 | 1           |

| 返回值说明 | 类型  | 示例        |
| ---------- | ----- | ----------- |
| 颜色数组   | Array | [1,1,1,0.5] |

调用方式：

```javascript
/**
 * 颜色保存到数组
 * @function toArray
 * @param {Array} array 颜色数组，例如[]，默认为[]
 * @param {Number} offset 偏移值 赋值会从偏移值的下标开始，默认0
 * @return {Array} 颜色数组 例如[1,1,1,0.5]
 **/
var color = new Engine.Color();
var array = color.toArray();
```

### toRGBArray

颜色保存到数组，值域 0-255

| 名称   | 说明   | 类型        | 是否必须   | 示例 |
| ------ | ------ | ----------- | ---------- | ---- |
| array  | 颜色值 | 数组 Array  | 否         | []   |
| offset | 偏移值 | 数字 Number | 否 ,默认 0 | 1    |

| 返回值说明   | 类型  | 示例              |
| ------------ | ----- | ----------------- |
| rgb 颜色数组 | Array | [120,255,100,0.5] |

调用方式：

```javascript
/**
 * 颜色保存到数组,值域0-255
 * @function toRGBArray
 * @param {Array} array 颜色数组，例如[]，默认为[]
 * @param {Number} offset 偏移值 赋值会从偏移值的下标开始，默认0
 * @return {Array} rgb颜色数组 例如[120,255,100,0.5]
 **/
var color = new Engine.Color();
var array = color.toRGBArray();
```


# 外部场景类

位于：Engine.ExternalScene

## 类声明

表示一个场景
继承自 Object3D 类

示例

```javascript
var scene = new Engine.ExternalScene();
```

## 属性

## 方法

### getNode

获取场景中的节点

| 名称 | 说明                                                    | 类型          | 是否必须 | 示例   |
| ---- | ------------------------------------------------------- | ------------- | -------- | ------ |
| name | 使用 name 值区分不同节点，请保证添加的节点有不同的 name | 字符串 String | 是       | "1232" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 获取场景中的节点
 * @function getNode
 * @param {String} name 使用name值区分不同节点，请保证添加的节点有不同的name
 * @return {Object} node对象
 * */
var scene = new Engine.ExternalScene();
scene.getNode("123");
```

### removeNodeByName

移除场景中的节点

| 名称 | 说明                                                    | 类型          | 是否必须 | 示例   |
| ---- | ------------------------------------------------------- | ------------- | -------- | ------ |
| name | 使用 name 值区分不同节点，请保证添加的节点有不同的 name | 字符串 String | 是       | "1232" |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 移除是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 移除场景中的节点
 * @function removeNodeByName
 * @param {String} name 使用name值区分不同节点，请保证添加的节点有不同的name
 * @return {Boolean} 移除是否成功
 * */
var scene = new Engine.ExternalScene();
scene.removeNodeByName("123");
```

### clearNodes

移除场景中的全部 node

调用方式：

```javascript
/**
 * 移除场景中的全部node
 * @function clearNodes
 * @return {void}
 * */
var scene = new Engine.ExternalScene();
scene.clearNodes();
```

### setNodeVisibleById

设置 node 的可见性

| 名称    | 说明                                                    | 类型           | 是否必须 | 示例   |
| ------- | ------------------------------------------------------- | -------------- | -------- | ------ |
| name    | 使用 name 值区分不同节点，请保证添加的节点有不同的 name | 字符串 String  | 是       | "1232" |
| visible | node 可见性                                             | 布尔值 boolean | 是       | true   |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 设置是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 设置node的可见性
 * @function setNodeVisibleById
 * @param {String} name 使用name值区分不同节点，请保证添加的节点有不同的name
 * @param {boolean} visible node可见性
 * @return {boolean} 设置是否成功
 * */
var scene = new Engine.ExternalScene();
scene.setNodeVisibleById("123", true);
```

### showAllNodes

设置全部 node 可见

调用方式：

```javascript
/**
 * 设置全部node可见
 * @function showAllNodes
 * @return {void}
 * */
var scene = new Engine.ExternalScene();
scene.showAllNodes();
```

### hideAllNodes

设置全部 node 不可见

调用方式：

```javascript
/**
 * 设置全部node不可见
 * @function hideAllNodes
 * @return {void}
 * */
var scene = new Engine.ExternalScene();
scene.hideAllNodes();
```


# 外部元素节点信息

位于：Engine.ExternalObjectNodeInfo

## 属性

### type

-   ExternalObjectNodeInfoType 类型

### nodeId

-

### matrix

### center

-   记录中心位置，因为元素的中心点不一定是原点，因此升版之后可能不在原来的位置，需要根据这个值来定位到原来位置

### dataSetId

-   type=ExternalObjectNodeInfoType.model 时候有效

### elementId

-   ExternalObjectNodeInfoType.component 时候有效

### elementsKey

-   type=ExternalObjectNodeInfoType.elements 时候有效

### children

-   type=ExternalObjectNodeInfoType.group 时候有效

# 外部元素转换器 ExternalObjectConverter

位于：Engine.ExternalObjectConverter

-   外部元素：由外部添加进来的数据集、元素、mesh 等，统称为外部元素，区别于场景中数据集的元素；
-   节点（node）：外部元素添加到场景后，视为场景里的一个节点，由 viewer 生成并持有，每个节点都有唯一标识，由本模块负责生成，所有在场景中的操作（如变换）都是根据这个节点标识进行的

## 类声明

表示一个转换器

| 名称        | 说明                                  | 类型          | 是否必须 | 示例                          |
| ----------- | ------------------------------------- | ------------- | -------- | ----------------------------- |
| host        | 数据的来源，一般为 Engine 服务端的地址 | 字符串 String | 是       | "https://engine.weigb.com" |
| projectUrl  | 项目 key                              | 字符串 String | 是       | "1232"                        |
| accessToken | 用户令牌                              | 字符串 String | 是       | "1232"                        |

示例

```javascript
var eoc = new Engine.ExternalObjectConverter(host, projectUrl, accessToken);
```

## 属性

## 方法

### getExternalObjectByDataSetKey

加载数据集数据，并组织成 THREE.Group 对象，数据集中的每个元素构成其 children

| 名称     | 说明       | 类型          | 是否必须 | 示例   |
| -------- | ---------- | ------------- | -------- | ------ |
| dataSetId | 数据集的 key | 字符串 String | 是       | "M123" |

| 返回值说明                                                               | 类型    | 示例 |
| ------------------------------------------------------------------------ | ------- | ---- |
| 返回 Promise 对象，成功回调参数为 THREE.Group 对象，失败参数表示失败原因 | Promise | null |

调用方式：

```javascript
/**
 * 加载数据集数据，并组织成THREE.Group对象，数据集中的每个元素构成其children
 * @function getExternalObjectByDataSetKey
 * @param { string }  dataSetId 数据集的key
 * @return { Promise } 返回Promise对象，成功回调参数为THREE.Group对象，失败参数表示失败原因
 */
var promise = eoc.getExternalObjectByDataSetKey("M123");
promise.then((group) => {
	console.log(group);
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 加载单个数据集 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/singleModals`)" href="">去体验</a> |

### getExternalObjectByElementId

加载元素数据，并组织成 THREE.Mesh 对象

| 名称         | 说明     | 类型          | 是否必须 | 示例       |
| ------------ | -------- | ------------- | -------- | ---------- |
| elementId | 元素 key | 字符串 String | 是       | "M123_456" |

| 返回值说明                                                               | 类型    | 示例 |
| ------------------------------------------------------------------------ | ------- | ---- |
| 返回 Promise 对象，成功回调参数为 THREE.Group 对象，失败参数表示失败原因 | Promise | null |

调用方式：

```javascript
/**
 * 加载元素数据，并组织成THREE.Mesh对象
 * @function getExternalObjectByElementId
 * @param { string }  elementId 元素key
 * @return { Promise } 返回Promise对象，成功回调参数为THREE.Mesh对象，失败参数表示失败原因
 */
var promise = eoc.getExternalObjectByElementId("M123_456");
promise.then((mesh) => {
	console.log(mesh);
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 加载单个元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/singleElement`)" href="">去体验</a> |

### getExternalObjectByElementsKey

加载元素数据，并组织成 THREE.Mesh 对象

| 名称          | 说明          | 类型             | 是否必须 | 示例       |
| ------------- | ------------- | ---------------- | -------- | ---------- |
| elementIds | 元素 key 数组 | 字符串数组 array | 是       | "M123_456" |

| 返回值说明                                                               | 类型    | 示例 |
| ------------------------------------------------------------------------ | ------- | ---- |
| 返回 Promise 对象，成功回调参数为 THREE.Group 对象，失败参数表示失败原因 | Promise | null |

调用方式：

```javascript
/**
 * 加载数据集数据，并组织成THREE.Group对象，所有元素构成其children
 * @function getExternalObjectByElementsKey
 * @param { array }  elementIds 元素key数组
 * @return { Promise } 返回Promise对象，成功回调参数为THREE.Group对象，失败参数表示失败原因
 */
var promise = eoc.getExternalObjectByElementsKey(["M123_456"]);
promise.then((group) => {
	console.log(group);
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 加载多个元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/singleElements`)" href="">去体验</a> |

### getExternalObjectByNodeInfo

加载数据集数据，并组织成 THREE.Group 对象，数据集中的每个元素构成其 children。nodeInfo 的样例数据可以调用 eoc.testData()方法获取

| 名称 | 说明     | 类型                         | 是否必须 | 示例   |
| ---- | -------- | ---------------------------- | -------- | ------ |
| info | 节点信息 | Engine.ExternalObjectNodeInfo | 是       | "1232" |

| 返回值说明                                                               | 类型    | 示例 |
| ------------------------------------------------------------------------ | ------- | ---- |
| 返回 Promise 对象，成功回调参数为 THREE.Group 对象，失败参数表示失败原因 | Promise | null |

调用方式：

```javascript
/**
 * 根据节点信息加载数据，根据节点类型，返回不同的对象，可能值有{THREE.Group，THREE.Mesh}
 * @function getExternalObjectByNodeInfo
 * @param { ExternalObjectNodeInfo }  info 节点信息
 * @return {Promise} 返回Promise对象，成功回调参数为THREE.Group对象，失败参数表示失败原因
 */
var promise = eoc.getExternalObjectByNodeInfo({});
promise.then((group) => {
	console.log(group);
});
```


# 视图类

位于：ENGINE.Viewer

## 属性

### viewerImpl

视图类具体实现

## 视图、场景相关方法

### addView

添加视图

| 名称         | 说明                    | 类型         | 是否必须 | 示例              |
|------------|-----------------------|------------|------|-----------------|
| dataSetId   | 数据集 key 或者 documentKey | 字符串 string | 是    | M123456         |
| projectKey | 项目 key                | 字符串 string | 是    | engine           |
| token      | 令牌                    | 字符串 string | 是    | "sdfgasdfasdhg" |
| share      | 分享 key                | 字符串 string | 否    | "sdfgasdfasdhg" |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 添加视图
 * @function addView
 * @param {string} dataSetId  数据集的Key或者documentKey
 * @param {string} projectKey  项目Key
 * @param {string} [token=""]  用户令牌
 * @param {string} [share=""]  分享key
 * @return {void}
 */
var viewer3D = new Engine.Viewer();
viewer3D.addView("M123456", "engine");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                  |
|------|-------------------------------------------------------------------------------------------------------|
| 添加视图 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/init`)" href="">去体验</a> |

### addViews

添加视图

| 名称         | 说明        | 类型         | 是否必须 | 示例              |
|------------|-----------|------------|------|-----------------|
| groupKey   | 组的 Key    | 字符串 string | 是    | "G123"          |
| dataSetIds  | 数据集 key 数组 | 数组 array   | 是    | ["M123456"]     |
| projectKey | 项目 key    | 字符串 string | 是    | engine           |
| token      | 令牌        | 字符串 string | 是    | "sdfgasdfasdhg" |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 添加视图组
 * @function addView
 * @param {string} groupKey  组的Key
 * @param {array} dataSetIds  数据集Key数组
 * @param {string} projectKey  项目Key
 * @param {string} [token=""]  用户令牌
 * @return {void}
 */
var viewer3D = new Engine.Viewer();
viewer3D.addViews("G123", ["M123456"], "engine", "asdfasdf");
```

### removeView

移除视图、数据集

| 名称       | 说明     | 类型         | 是否必须 | 示例      |
|----------|--------|------------|------|---------|
| dataSetId | 数据集 key | 字符串 string | 是    | M123456 |

| 返回值说明    | 类型          | 示例   |
|----------|-------------|------|
| 返回是否执行成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 卸载指定数据集
 * @function removeView
 * @param {String} dataSetId - 数据集Key
 * @return {void}
 */
var viewer3D = new Engine.Viewer();
var result = viewer3D.removeView("M123456");
```

### removeAllView

移除视图、数据集

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 卸载所有数据集
 * @function removeAllView
 * @return {void}
 */
var viewer3D = new Engine.Viewer();
viewer3D.removeAllView();
```

### loadElements

加载指定的元素

| 名称               | 说明      | 类型                   | 是否必须 | 示例                                         |
|------------------|---------|----------------------|------|--------------------------------------------|
| key              | 元素 key  | 字符串 string 或数组 Array | 是    | M123456_123456 或 [M123456_123,M123456_456] |
| startCallback    | 加载开始的回调 | 方法 function          | 否    | function(){}                               |
| progressCallback | 加载过程的回调 | 方法 function          | 否    | function(){}                               |
| finishCallback   | 加载结束的回调 | 方法 function          | 否    | function(){}                               |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

使用方法如下： 依赖：最新的服务端版本（提供元素和几何包的关系），研发环境已经提供。 当没有服务端支持时，也可以试验加载指定元素的功能。
1、修改 BIMWINNER.Engine.GlobalData.DEBUG = true;
2、在加载数据集之前执行 window.geoidToFileKeyMap={}; 3、数据集正常加载完成之后，保存 window.geoidToFileKeyMap 中的数据 4、修改
BIMWINNER.Engine.GlobalData.DEBUG = false; 5、在按需加载之前定义 window.geoidToFileKeyMap={"1":"
Z3JvdXAxLE0wMC9BRC85QS93S2dIQmwxeUx4U0FDZVRGQUFzUzBoM0VDTG8wNTI0Lmd6"} （第三步中保存的数据）

    加载、卸载指定元素：
                   1、修改 BIMWINNER.Engine.GlobalData.LoadComponentOnDemand = true;
     2、执行addview 方法，这时只加载基本数据，不会显示数据集和元素
     3、在数据集加载完成的回调之后执行 viewer3D.loadElements 可以加载指定元素
     4、执行 viewer3D.unloadElements 可以卸载指定元素

说明： 1、加载、卸载方法可以重复调用 2、如果要加载的元素不存在于已经加载的数据集中，那么不会有结果

调用方式：

```javascript
/**
 * 加载指定的元素
 * @function loadElements
 * @param {string|array} keys  元素key
 * @param {function} startCallback  开始时的回调
 * @param {function} progressCallback  过程中的回调
 * @param {function} finishCallback  完成之后的回调
 * @return {void}
 */
viewer3D.loadElements(
    "M123456_456",
    function () {
        //开始加载
    },
    function () {
        //加载进度
    },
    function () {
        //加载完成
    }
);
```

### unloadElements

卸载指定的元素

| 名称             | 说明      | 类型                   | 是否必须 | 示例                                         |
|----------------|---------|----------------------|------|--------------------------------------------|
| key            | 元素 key  | 字符串 string 或数组 Array | 是    | M123456_123456 或 [M123456_123,M123456_456] |
| finishCallback | 卸载结束的回调 | 方法 function          | 否    | function(){}                               |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 卸载指定的元素
 * @function unloadElements
 * @param {string|array} keys  元素key
 * @param {function} finishCallback  完成之后的回调
 * @return {void}
 */
viewer3D.unloadElements("M123456_456", function () {
    //卸载完成完成
});
```

### getOriginalView

获取初始视角

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型        | 示例                            |
|-------|-----------|-------------------------------|
| 初始视角  | 对象 object | {position:{},target:{},up:{}} |

调用方式：

```javascript
/**
 * 获取初始视角
 * @function getOriginalView
 * @return {object} {position:{},target:{},up:{}}
 */
var view = viewer3D.getOriginalView();
```

### setOriginalView

设置复位的视角

| 名称       | 说明    | 类型                   | 是否必须 | 示例                     |
|----------|-------|----------------------|------|------------------------|
| position | 相机位置  | 对象 object 或 数组 Array | 是    | {x:1,y:1,z:1}或 [1,1,1] |
| target   | 相机焦点  | 对象 object 或 数组 Array | 是    | {x:1,y:1,z:1}或 [1,1,1] |
| up       | 相机正方向 | 对象 object 或 数组 Array | 是    | {x:0,y:0,z:1}或 [0,0,1] |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 设置复位的视角
 * @function setOriginalView
 * @param {object} position  相机位置
 * @param {object} target  相机焦点
 * @param {object} up  相机正方向
 * @return {void}
 */
viewer3D.setOriginalView(
    {
        x: 1,
        y: 1,
        z: 1,
    },
    {
        x: 1,
        y: 1,
        z: 1,
    },
    {
        x: 1,
        y: 1,
        z: 1,
    }
);
```

### render

渲染

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 渲染视图
 * @function render
 */
viewer3D.render();
```

### syncRender

同步的方式渲染视图（如果没有必要，请不要使用同步的方式渲染视图）

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 同步的方式渲染视图（如果没有必要，请不要使用同步的方式渲染视图）
 * @function syncRender
 * @return {void}
 */
viewer3D.syncRender();
```

### setSceneBackGroundColor

设置场景背景色

| 名称      | 说明   | 类型                             | 是否必须 | 示例      |
|---------|------|--------------------------------|------|---------|
| color   | 颜色   | 字符串 string 值域(#000000-#ffffff) | 是    | #00ff00 |
| opacity | 不透明度 | 数字 number 值域(0-1)              | 否    | 1       |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 设置场景背景色
 * @function setSceneBackGroundColor
 * @param {string}  color 要设置的颜色，范围 #000000-#FFFFFF
 * @param{number} opacity   要设置的不透明度，范围 0-1
 * @return {void}
 */
viewer3D.setSceneBackGroundColor("#00ff00");
```

**demo 示例**

| 示例名称    | 示例地址                                                                                                             |
|---------|------------------------------------------------------------------------------------------------------------------|
| 设置场景背景色 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/backgroundColor`)" href="">去体验</a> |

### resetSceneBackgroundColor

重置场景背景色，恢复到初始的渐变色

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 重置场景背景色，恢复到初始的渐变色
 * @function resetSceneBackGroundColor
 * @return {void}
 */
viewer3D.resetSceneBackGroundColor();
```

**demo 示例**

| 示例名称    | 示例地址                                                                                                             |
|---------|------------------------------------------------------------------------------------------------------------------|
| 重置场景背景色 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/backgroundColor`)" href="">去体验</a> |

### resize

设置场景大小，修改窗口大小，单位 px

| 名称     | 说明  | 类型          | 是否必须 | 示例  |
|--------|-----|-------------|------|-----|
| width  | 窗口宽 | 整型数字 number | 是    | 100 |
| height | 窗口高 | 整型数字 number | 是    | 200 |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 修改窗口大小，单位 px
 * @function resize
 * @param {Number} width - 窗口宽
 * @param {Number} height - 窗口高
 */
viewer3D.resize(100, 200);
```

### autoResize

自动计算并修改窗口大小。在单三维展示以外的页面中，您应该使用 resize 方法明确指定画布大小。

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 自动修改窗口大小，单位 px
 * @function autoResize
 * @return {void}
 */
viewer3D.autoResize();
```

### resetScene

复原场景

| 名称                | 说明            | 类型          | 是否必须 | 示例   |
|-------------------|---------------|-------------|------|------|
| state             | 复原参数          | 对象 object   | 否    | {}   |
| state.visible     | 是否复位元素的可见性    | 布尔值 boolean | 否    | true |
| state.selected    | 是否清空高亮列表      | 布尔值 boolean | 否    | true |
| state.transparent | 是否清空半透明列表     | 布尔值 boolean | 否    | true |
| state.colorfully  | 是否复位元素的颜色、透明度 | 布尔值 boolean | 否    | true |
| state.view        | 是否复位视角到初始位置   | 布尔值 boolean | 否    | true |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 复原场景
 * @function resetScene
 * @param {object} [state]  复原的选项(不传参时恢复所有选项)
 * @param {boolean} [state.visible]   是否复位元素的可见性
 * @param {boolean} [state.selected]   是否清空高亮列表
 * @param {boolean} [state.transparent]  是否清空半透明列表
 * @param {boolean} [state.colorfully]   是否复位元素的颜色、透明度
 * @param {boolean} [state.view]   是否复位视角到初始位置
 * @return {void}
 */
viewer3D.resetScene({ view: true });
```

### getSceneState

获取场景的状态，包括：相机状态、元素状态、数据集状态，选中状态

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型  | 示例                                                      |
|-------|-----|---------------------------------------------------------|
| 场景状态  | 对象  | {state: "",camera: "",selection: [],modelSelection: []} |

调用方式：

```javascript
/**
 * 获取场景的状态，包括：相机状态、元素状态、数据集状态，选中状态
 * @function getSceneState
 * @return {Object} 场景状态 {
            state: state,
            camera: camera,
            selection: selection,
            modelSelection: modelSelection
        }
 */
let state = viewer3D.getSceneState();
```

### setSceneState

还原场景的状态，包括：相机状态、元素状态、数据集状态，选中状态

| 名称                   | 说明       | 类型                | 是否必须 | 示例                                                                                                                                |
|----------------------|----------|-------------------|------|-----------------------------------------------------------------------------------------------------------------------------------|
| state                | 场景状态     | 对象 object         | 是    | {}                                                                                                                                |
| state.state          | 元素和数据集的状态 | JSON 字符串类型 string | 是    | {"isolateAction":null,"modelIsolateAction":null,"modelActions":[],"actions":[],"sceneState":0,"version":"1.0"}                    |
| state.camera         | 相机的状态    | JSON 字符串类型 string | 是    | {"name":"persp","position":{"x":6527,"y":12408,"z":3452},"target":{"x":-1873,"y":1005,"z":670},"up":{"x":0,"y":0,"z":1},"fov":45} |
| state.selection      | 选中元素数组   | 数组 array          | 是    | ["M123_456"]                                                                                                                      |
| state.modelSelection | 选中数据集数组   | 数组 array          | 是    | ["M123"]                                                                                                                          |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 还原场景的状态，包括：相机状态、元素状态、数据集状态，选中状态
 * @function setSceneState
 * @param {Object} state 场景状态
 * @param {String} [state.state] 元素和数据集的状态
 * @param {String} [state.camera] 相机的状态
 * @param {Array} [state.selection] 选中元素数组
 * @param {Array} [state.modelSelection] 选中数据集数组
 * @return {void}
 */
viewer3D.setSceneState({
    state: "",
    camera: "",
    selection: [],
    modelSelection: [],
});
```

### getScreenShot

获取场景截图

| 名称              | 说明                                    | 类型               | 是否必须 | 示例                |
|-----------------|---------------------------------------|------------------|------|-------------------|
| option          | 截图参数,若指定了参数，则只能使用回调函数才能获取到数据，无法使用返回值。 | 对象 object        | 是    | {}                |
| option.color    | 背景颜色值 ，默认为透明                          | JSON字符串类型 string | 否    | new Engine.Color() |
| option.width    | 场景截图的宽度，要求大于0，默认为场景显示的大小              | JSON字符串类型 string | 否    | 100               |
| option.height   | 场景截图的高度 ,要求大于0，默认为场景显示的大小             | 数组 array         | 否    | 100               |
| option.callback | 回调函数,参数为base64格式图片                    | 数组 array         | 否    | function(){}      |

| 返回值说明       | 类型     | 示例                              |
|-------------|--------|---------------------------------|
| base64 图形数据 | String | "data:image/png;base64,iVBORw0" |

调用方式：

```javascript
/**
 * 获取场景截图
 * @function getScreenShot
 * @param {Object} option 截图参数,若指定了参数，则只能使用回调函数才能获取到数据，无法使用返回值。
 * @param {Engine.Color} [option.color] 背景颜色值，默认为透明
 * @param {Number} [option.width] 场景截图的宽度，要求大于0，默认为场景显示的大小
 * @param {Number} [option.height] 场景截图的高度，要求大于0，默认为场景显示的大小
 * @param {function} [option.callback] 回调函数，参数为base64格式图片，
 * @return {String} 如果存在回调函数，则返回 null， 否则 返回 base64 图形数据
 */
viewer3D.getScreenShot({
    color: new Engine.Color(),
    width: 100,
    height: 100,
    callback: function (a) {
    },
});
```

### destroy

销毁整个 Viewer 实例

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
/**
 * 销毁整个Viewer实例
 * @function destroy
 * @return {void}
 */
viewer3D.destroy();
```

### getCanvasSize

获取绘制画布的大小

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明 | 类型            | 示例                                   |
|-------|---------------|--------------------------------------|
| 画布大小  | THREE.Vector2 | {x:100,y:200},{width:100,height:200} |

调用方式：

```javascript
/**
 * 获取绘制画布的大小
 * @function getCanvasSize
 * @return {THREE.Vector2} 画布大小{x:100,y:200},{width:100,height:200}
 */
let size = viewer3D.getCanvasSize();
```

## 视图控制器相关

### enableViewController

使视图控制器可用，当初始化时没有启用，也可以通过这个接口开启

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明  | 类型          | 示例   |
|--------|-------------|------|
| 执行是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 使视图控制器可用
 * @function enableViewController
 * @return {Boolean} 执行是否成功
 */
viewer3D.enableViewController();
```

**demo 示例**

| 示例名称  | 示例地址                                                                                                            |
|-------|-----------------------------------------------------------------------------------------------------------------|
| 视图控制器 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/viewController`)" href="">去体验</a> |

### disableViewController

使视图控制器不可用

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明  | 类型          | 示例   |
|--------|-------------|------|
| 执行是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 使视图控制器不可用
 * @function disableViewController
 * @return {Boolean} 执行是否成功
 */
viewer3D.disableViewController();
```

## 获取数据

### getAllElementsKey

获取所有元素的 key

| 名称  | 说明  | 类型  | 是否必须 | 示例  |
|-----|-----|-----|------|-----|
| 无   | 无   | 无   | 无    | 无   |

| 返回值说明      | 类型    | 示例                |
|------------|-------|-------------------|
| 元素 key 的列表 | Array | ["c1","c2"，"c3"]) |

调用方式：

```javascript
/**
 * 获取所有元素的key
 * @function getAllElementsKey
 * @return {Array} ["c1","c2"，"c3"]
 */
let list = viewer3D.getAllElementsKey();
```

**demo 示例**

| 示例名称        | 示例地址                                                                                                     |
|-------------|----------------------------------------------------------------------------------------------------------|
| 获取所有元素的 key | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/getMesh`)" href="">去体验</a> |

### getElementsKeyByDataSetKey

获取指定数据集的所有元素的 key

| 名称       | 说明     | 类型         | 是否必须 | 示例     |
|----------|--------|------------|------|--------|
| dataSetId | 数据集 key | 字符串 String | 是    | "M123" |

| 返回值说明      | 类型  | 示例               |
| --------------- | ----- | ------------------ |
| 元素 key 的列表 | Array | ["c1","c2"，"c3"]) |

调用方式：

```javascript
/**
 * 获取指定数据集的所有元素的key
 * @function getElementsKeyByDataSetKey
 * @param {String} dataSetId 数据集key
 * @return {Array} ["c1","c2"，"c3"]
 */
let list = viewer3D.getElementsKeyByDataSetKey("M123");
```

### getElementIdsByName

获取元素的 key，通过元素名称

| 名称             | 说明                                                                  | 类型           | 是否必须 | 示例                                                    |
| ---------------- | --------------------------------------------------------------------- | -------------- | -------- | ------------------------------------------------------- |
| name             | 名称                                                                  | 字符串 String  | 是       | "墙"                                                    |
| option           | 选项                                                                  | 对象 Object    | 否       | {regExp:".\*(墙){1,}",matchAll:false,{matchCase:false}} |
| option.matchCase | 是否区分大小写，默认 true                                             | 布尔值 boolean | 否       | false                                                   |
| option.matchAll  | 是否完全匹配，默认 true，否则只要元素名称中包含 name 参数就认为匹配。 | 布尔值 boolean | 否       | false                                                   |
| option.regExp    | 用正则表达式匹配字符串，如果该参数不为空，则忽略 matchAll 选项。      | 字符串 string  | 否       | ".\*(墙){1,}"                                           |

| 返回值说明      | 类型  | 示例               |
| --------------- | ----- | ------------------ |
| 元素 key 的列表 | Array | ["c1","c2"，"c3"]) |

调用方式：

```javascript
/**
 * 获取元素的key，通过元素名称
 * @method getElementIdsByName
 * @param {String} name 名称
 * @param {Object} [option] 选项
 * @param {boolean} [option.matchCase] 是否区分大小写，默认true
 * @param {boolean} [option.matchAll] 是否完全匹配，默认true，否则只要元素名称中包含name参数就认为匹配。
 * @param {string} [option.regExp] 用正则表达式匹配字符串，如果该参数不为空，则忽略matchAll选项。
 * @return {Array} ["c1","c2"，"c3"]
 */
let list = viewer3D.getElementIdsByName("基础墙");
```

### getElementIdsByType

获取元素的 key，通过元素类型

| 名称             | 说明                                                                  | 类型           | 是否必须 | 示例                                                    |
| ---------------- | --------------------------------------------------------------------- | -------------- | -------- | ------------------------------------------------------- |
| type             | 类型                                                                  | 字符串 String  | 是       | "墙"                                                    |
| option           | 选项                                                                  | 对象 Object    | 否       | {regExp:".\*(墙){1,}",matchAll:false,{matchCase:false}} |
| option.matchCase | 是否区分大小写，默认 true                                             | 布尔值 boolean | 否       | false                                                   |
| option.matchAll  | 是否完全匹配，默认 true，否则只要元素类型中包含 type 参数就认为匹配。 | 布尔值 boolean | 否       | false                                                   |
| option.regExp    | 用正则表达式匹配字符串，如果该参数不为空，则忽略 matchAll 选项。      | 字符串 string  | 否       | ".\*(墙){1,}"                                           |

| 返回值说明      | 类型  | 示例               |
| --------------- | ----- | ------------------ |
| 元素 key 的列表 | Array | ["c1","c2"，"c3"]) |

调用方式：

```javascript
/**
 * 获取元素的key，通过元素类型
 * @method getElementIdsByType
 * @param {String} type 类型
 * @param {Object} [option] 选项
 * @param {boolean} [option.matchCase] 是否区分大小写，默认true
 * @param {boolean} [option.matchAll] 是否完全匹配，默认true，否则只要元素类型中包含type参数就认为匹配。
 * @param {string} [option.regExp] 用正则表达式匹配字符串，如果该参数不为空，则忽略matchAll选项。
 * @return {Array} ["c1","c2"，"c3"]
 */
let list = viewer3D.getElementIdsByType("墙");
```

### getElementIdsByProperty

获取元素的 key，通过指定的元素属性

| 名称             | 说明                                                                   | 类型           | 是否必须 | 示例                                                    |
| ---------------- | ---------------------------------------------------------------------- | -------------- | -------- | ------------------------------------------------------- |
| key              | 属性 key                                                               | 字符串 String  | 是       | "name"                                                  |
| value            | 属性值                                                                 | 字符串 String  | 是       | "123"                                                   |
| option           | 选项 ，属性值为字符串时生效                                            | 对象 Object    | 否       | {regExp:".\*(墙){1,}",matchAll:false,{matchCase:false}} |
| option.matchCase | 是否区分大小写，默认 true                                              | 布尔值 boolean | 否       | false                                                   |
| option.matchAll  | 是否完全匹配，默认 true，否则只要元素属性中包含 value 参数就认为匹配。 | 布尔值 boolean | 否       | false                                                   |
| option.regExp    | 用正则表达式匹配字符串，如果该参数不为空，则忽略 matchAll 选项。       | 字符串 string  | 否       | ".\*(墙){1,}"                                           |

| 返回值说明      | 类型  | 示例               |
| --------------- | ----- | ------------------ |
| 元素 key 的列表 | Array | ["c1","c2"，"c3"]) |

调用方式：

```javascript
/**
 * 获取元素的key，通过指定的元素属性
 * @method getElementIdsByProperty
 * @param {String} key 属性key
 * @param {String} value 属性值
 * @param {Object} [option] 选项,属性值为字符串时生效
 * @param {boolean} [option.matchCase] 是否区分大小写，默认true
 * @param {boolean} [option.matchAll] 是否完全匹配，默认true，否则只要元素属性中包含value参数就认为匹配。
 * @param {string} [option.regExp] 用正则表达式匹配字符串，如果该参数不为空，则忽略matchAll选项。
 * @return {Array} ["c1","c2"，"c3"]
 */
let list = viewer3D.getElementIdsByProperty("name", "123");
```

### getElementsByKey

获取指定元素的信息

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| keys | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明                           | 类型  | 示例                                                                       |
| ------------------------------------ | ----- | -------------------------------------------------------------------------- |
| 数组中是元素对象，对象内部是节点数组 | Array | [{elementId:[{node}]},{elementId:[{node}]}，{elementId:[{node}]}] |

调用方式：

```javascript
/**
 * 获取指定元素的信息
 * @function getElementsByKey
 * @param {array/string} keys  元素key数组或元素key
 * @return {Array} [{elementId:[{node}]},{elementId:[{node}]}，{elementId:[{node}]}] 数组中是元素对象，对象内部是节点数组
 */
let list = viewer3D.getElementsByKey("M123_123");
```

**demo 示例**

| 示例名称                     | 示例地址                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 获取指定数据集的所有元素的 key | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/getMesh`)" href="">去体验</a> |

### getDataSetFloorMapsByKey

获取数据集的小地图信息

| 名称     | 说明                                                                                                                                                                                                                                | 类型          | 是否必须 | 示例         |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------- | ------------ |
| keys     | 数据集标识                                                                                                                                                                                                                            | 字符串 string | 是       | M123456      |
| callback | 回调函数,参数：{msg: string, data: object 或 undefined}。4.18.0 版本开始支持，如果传了该参数，那么从服务端获取小地图。否则从前端获取小地图，如果需要从前端生成小地图，需要在数据集加载之前调整 GlobalData.EnableCreateMiniMap 为 true | 方法 function | 是       | function(){} |

| 返回值说明                                                                       | 类型   | 示例                            |
| -------------------------------------------------------------------------------- | ------ | ------------------------------- |
| 包含 msg 和 data 属性，如果 msg 为"success"则 data 值有效，否则 msg 表示错误信息 | Object | {msg:"success", data:[地图数据] |

调用方式：

```javascript
/**
 * 获取数据集的小地图信息
 * msg为"success"的时候，data为有效值
 * @param {string} key 数据集key
 * @param {function} callback 回调函数
 * @return {object} {msg: string, data: object | undefined}
 */
let list = viewer3D.getDataSetFloorMapsByKey("M123", function () {
    });
```

### sortElementsById

通过元素 id，根据元素类型从一组元素中筛选出符合指定类型的元素 id

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 key | 字符串 string              | 是       | M123456             |
| type     | 元素类型 | 字符串 string              | 是       | "门"                |

调用方式：

```javascript
/**
 * 根据元素类型筛选出元素id，通过id
 * @function sortElementsById
 * @param ids {array/string} 元素id数组或元素id
 * @param dataSetId {string} 元素所属的数据集的Key
 * @param type {string} 元素类型 ，如墙、窗等
 * @return ids{Array} id数组
 */
viewer3D.sortElementsById([
    "123456",
    "234567"
], "M123456", "门");
```

### sortElementsByKey

通过元素 key，根据元素类型从一组元素中筛选出符合指定类型的元素 key

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |
| type | 元素类型 | 字符串 string              | 是       | "窗"                                        |

调用方式：

```javascript
/**
 * 根据元素类型筛选出元素key，通过key
 * @sortElementsById
 * @param key {array/string} 元素key数组或元素key
 * @param type {string} 元素类型 ，如墙、窗等
 * @return keys{Array} 元素key数组
 */
viewer3D.sortElementsByKey([
    "M123456_123456",
    "M123456_123457"
], "门");
```

### getElementsAttributeById

通过元素 id 获取元素的属性

| 名称     | 说明     | 类型          | 是否必须 | 示例         |
| -------- | -------- | ------------- | -------- | ------------ |
| ids      | 元素 id  | 字符串 string | 是       | 123456       |
| dataSetId | 数据集 key | 字符串 string | 是       | M123456      |
| callback | 回调函数 | 函数 function | 是       | function(){} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 通过元素id获取元素的属性
 * @function getElementsAttributeById
 * @param {string} id  元素id
 * @param {string}  dataSetId 元素所属的数据集的Key
 * @param {function} callback  回调函数
 * @return {void}
 */
viewer3D.getElementsAttributeById("234567", "M123456", function (result) {
    console.log(result);
});
```

### getElementsAttributeByKey

通过元素 key 获取元素的属性

| 名称     | 说明     | 类型          | 是否必须 | 示例           |
| -------- | -------- | ------------- | -------- | -------------- |
| key      | 元素 key | 字符串 string | 是       | M123456_123456 |
| callback | 回调函数 | 函数 function | 是       | function(){}   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 通过元素id获取元素的属性
 * @function getElementsAttributeByKey
 * @param {string} key  元素key
 * @param {function} callback 回调函数
 * @return {void}
 */
viewer3D.getElementsAttributeByKey("M123_234567", function (result) {
    console.log(result);
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| 获取元素信息 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/getElementsAttributeByKey`)" href="">去体验</a> |

### cloneComponentByKey

克隆元素，从 5.1.0 版本开始，第二个参数无效，克隆出来的元素（一个原生的 THREE.Mesh 对象）不会添加到场景中。

| 名称                                   | 说明               | 类型                                            | 是否必须 | 示例           |
| -------------------------------------- | ------------------ | ----------------------------------------------- | -------- | -------------- |
| key                                    | 元素 key           | 字符串 string                                   | 是       | M123456_123456 |
| controllerName(5.1.0 版本开始不再支持) | 元素变换控制器名称 | string:["translate"&#124;"scale"&#124;"rotate"] | 否       | "translate"    |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 克隆元素mesh| THREE.Mesh | THREE.Mesh |

调用方式：

```javascript
/**
 * 从5.1.0版本开始，第二个参数无效，克隆出来的元素（一个原生的THREE.Mesh对象）不会添加到场景中。
 * 根据指定的元素key，克隆元素（只针对ENGINE解析生成的场景内部元素使用）
 * 克隆出来的元素会自带两个额外属性
 * xxx.byClone {boolean} 标识元素此对象时被克隆出来的
 * xxx.originMId {string} 标识元素的原始材质Id
 * xxx.originElementId 标识元素原始元素key
 * @function cloneComponentByKey
 * @param {string} key -元素key
 * @param {"translate"|"scale"|"rotate"} [controllerName] -（从5.1.0版本开始该参数无效）控制器名称
 *  1:克隆完成后，克隆元素会显示在原始元素位置，不易区分克隆是否完成，此时可以通过添加控制器表现克隆以完成
 *  2:在业务上，克隆元素绘制的位置也并非是用户期望的位置，此时也可以通过此参数生成的变换控制器拖动旋转缩放元素至用户期望位置
 * @returns {object} -返回被克隆的元素及元素key，用户可以自行修改mesh及通过key调用ENGINE方法.（从5.5.0版本开始只返回元素mesh对象）
 如: THREE.Mesh|MeshEx
 */
viewer3D.cloneComponentByKey("M123_234567", "translate");
```

### setCloneComponentMaterialsByKey

设置克隆元素材质

| 名称                | 说明                                 | 类型                        | 是否必须 | 示例           |
| ------------------- | ------------------------------------ | --------------------------- | -------- | -------------- |
| CloneComponentByKey | 克隆元素的元素 key                   | 字符串 string               | 是       | M123456_123456 |
| materials           | THREE.Material&#124;THREE.Material[] | 对象 object &#124; obejct[] | 是       | THREE.Material |
| orders              | 材质顺序或顺序数组                   | 数字 number &#124; number[] | 否       | [0,2]          |

| 返回值说明                                                             | 类型    | 示例                                                             |
| ---------------------------------------------------------------------- | ------- | ---------------------------------------------------------------- |
| result:指定元素 key 的 mesh 不存在或者 mesh 不是克隆元素时会有错误返回 | boolean | false                                                            |
| code:指定元素 key 的 mesh 不存在或者 mesh 不是克隆元素时会有错误返回   | number  | -1:表示 key 对应的元素不错在,-2:表示元素不是克隆接口克隆出的元素 |

调用方式：

```javascript
/**
 * 修改cloneComponentByKey方法生成克隆元素的材质
 * @function setCloneComponentMaterialsByKey
 * @param {string} CloneComponentByKey -克隆出来元素的元素key
 * @param {THREE.Material[]|THREE.Material} materials -材质数组
 * @param {number[]|number} [orders] -材质顺序,orders表明材质参数与mesh材质对象的对应关系，
 *  例如:1：当表示材质参数第一个材质对象对应mesh中第二个材质对象的时候，就可以设置orders=[1],对应下标以0开始
 *      2：当orders不存在时,会根据材质参数的长度依次替换mesh材质对象的参数，
 *      3：当mesh材质对象长度为2的时候，如果orders序号大于0时，方法将跳出，不在继续向下执行
 */
viewer3D.setCloneComponentMaterialsByKey("M123_234567", materials.orders);
```

### pickByPoint

根据屏幕坐标点，模拟点击操作得到选中元素

| 名称  | 说明   | 类型        | 是否必须 | 示例      |
| ----- | ------ | ----------- | -------- | --------- |
| point | 坐标点 | 对象 object | 是       | {x:0,y:0} |

| 返回值说明              | 类型   | 示例 |
| ----------------------- | ------ | ---- |
| 拾取结果的对象          | object | 无   |
| object.elementId     | object | 无   |
| object.worldPosition    | object | 无   |
| object.worldBoundingBox | object | 无   |
| object.faceIndex        | object | 无   |

调用方式：

```javascript
/**
 * 根据屏幕坐标点，模拟点击操作得到选中元素，返回选中信息,包括：
 *  elementId ：选中元素的Key
 *  worldPosition : 选中元素被选中的点的世界坐标
 *  worldBoundingBox : 选中元素的包围盒
 *  faceIndex : 选中元素被选中的面
 * @method pickByPoint
 * @param {Object} point - 坐标点({x:0, y: 0})
 * @return {Object} - 选中元素信息,如果没有元素选中，返回null
 */
viewer3D.pickByPoint({
    x: 0,
    y: 0,
});
```

### calculateMinDistance

计算两个元素之间的最小距离

| 名称          | 说明           | 类型          | 是否必须 | 示例       |
| ------------- | -------------- | ------------- | -------- | ---------- |
| elementId  | 元素 key       | 字符串 string | 是       | "M123_456" |
| elementId2 | 第二个元素 key | 字符串 string | 是       | "M123_456" |

| 返回值说明         | 类型          | 示例 |
| ------------------ | ------------- | ---- |
| 返回结果的对象     | object        | 无   |
| object.start       | THREE.Vector3 | 无   |
| object.end         | THREE.Vector3 | 无   |
| object.minDistance | Number        | 无   |

调用方式：

```javascript
/**
 * 计算两个元素之间的最小距离，返回的信息包括：
 *  start ：起点坐标
 *  end : 终点坐标
 *  minDistance : 最小距离
 * @method calculateMinDistance
 * @param {string} elementId 元素key
 * @param {string} elementId2 第二个元素key
 * @return {Object} - 最小距离信息
 */
viewer3D.calculateMinDistance({
    x: 0,
    y: 0,
});
```

## 坐标转换

### getScreenCoordFromSceneCoord

获取场景坐标（三维）对应的屏幕坐标（二维）

| 名称  | 说明         | 类型                      | 是否必须 | 示例                   |
| ----- | ------------ | ------------------------- | -------- | ---------------------- |
| coord | 三维空间坐标 | 数组 Array 或 对象 object | 是       | [1,2,1]或{x:1,y:2,z:1} |

| 返回值说明 | 类型       | 示例        |
| ---------- | ---------- | ----------- |
| 屏幕坐标   | 数组 Array | [100,200,1] |

调用方式：

```javascript
/**
 * 获取场景坐标（三维）对应的屏幕坐标（二维）
 * @function getScreenCoordFromSceneCoord
 * @param {array/THREE.Vector3} coord  三维空间向量
 * @return {Array} 屏幕坐标，第三个数值表示是否在相机后边，1表示是，0表示否
 */
viewer3D.getScreenCoordFromSceneCoord([
    1,
    2,
    3
]);
```

### getWorldPositionFromLocalPositionByDataSetKey

从数据集的局部坐标空间点获取世界空间坐标点

| 名称     | 说明           | 类型                      | 是否必须 | 示例                   |
| -------- | -------------- | ------------------------- | -------- | ---------------------- |
| point    | 数据集局部坐标点 | 数组 Array 或 对象 object | 是       | [1,2,1]或{x:1,y:2,z:1} |
| dataSetId | 数据集 key       | 字符串 string             | 是       | M123456                |

| 返回值说明   | 类型       | 示例        |
| ------------ | ---------- | ----------- |
| 世界坐标数组 | 数组 Array | [100,200,1] |

调用方式：

```javascript
/**
 * 从数据集的局部坐标空间点获取世界空间坐标点
 * @function getWorldPositionFromLocalPositionByDataSetKey
 * @param {array/THREE.Vector3} point  数据集局部坐标点
 * @param {string} dataSetId  数据集key
 * @return {Array} 世界坐标数组
 */
viewer3D.getWorldPositionFromLocalPositionByDataSetKey([
    1,
    2,
    3
], "M123");
```

### getLocalPositionFromWorldPositionByDataSetKey

从世界坐标空间点获取数据集局部空间坐标点

| 名称     | 说明       | 类型                      | 是否必须 | 示例                   |
| -------- | ---------- | ------------------------- | -------- | ---------------------- |
| point    | 世界坐标点 | 数组 Array 或 对象 object | 是       | [1,2,1]或{x:1,y:2,z:1} |
| dataSetId | 数据集 key   | 字符串 string             | 是       | M123456                |

| 返回值说明         | 类型       | 示例        |
| ------------------ | ---------- | ----------- |
| 数据集局部坐标点数组 | 数组 Array | [100,200,1] |

调用方式：

```javascript
/**
 * 从世界坐标空间点获取数据集局部空间坐标点
 * @function getLocalPositionFromWorldPositionByDataSetKey
 * @param {array/THREE.Vector3} point  世界坐标点
 * @param {string} dataSetId  数据集key
 * @return {Array} 数据集局部坐标点数组
 */
viewer3D.getLocalPositionFromWorldPositionByDataSetKey([
    1,
    2,
    3
], "M123");
```

### getWorldPositionListFromLocalPositionListByDataSetKey

从数据集的局部坐标空间点获取世界空间坐标点

| 名称     | 说明           | 类型          | 是否必须 | 示例                    |
| -------- | -------------- | ------------- | -------- | ----------------------- |
| list     | 数据集局部坐标点 | 数组 Array    | 是       | [THREE.Vector3,[x,y,z]] |
| dataSetId | 数据集 key       | 字符串 string | 是       | M123456                 |

| 返回值说明   | 类型       | 示例              |
| ------------ | ---------- | ----------------- |
| 世界坐标数组 | 数组 Array | [[x,y,z],[x,y,z]] |

调用方式：

```javascript
/**
 * 从数据集的局部坐标空间点获取世界空间坐标点
 * @function getWorldPositionListFromLocalPositionListByDataSetKey
 * @param {array} list  数据集局部坐标点数组[THREE.Vector3,[x,y,z]]
 * @param {string} dataSetId  数据集key
 * @return {Array} 世界坐标点数组 [[x,y,z],[x,y,z]]
 */
viewer3D.getWorldPositionListFromLocalPositionListByDataSetKey([
    new THREE.Vector3(),
    [
        1,
        2,
        3
    ]
], "M123");
```

### getLocalPositionListFromWorldPositionListByDataSetKey

从世界坐标空间点获取数据集局部空间坐标点

| 名称     | 说明           | 类型                      | 是否必须 | 示例                    |
| -------- | -------------- | ------------------------- | -------- | ----------------------- |
| list     | 世界坐标点数组 | 数组 Array 或 对象 object | 是       | [THREE.Vector3,[x,y,z]] |
| dataSetId | 数据集 key       | 字符串 string             | 是       | M123456                 |

| 返回值说明         | 类型       | 示例              |
| ------------------ | ---------- | ----------------- |
| 数据集局部坐标点数组 | 数组 Array | [[x,y,z],[x,y,z]] |

调用方式：

```javascript
/**
 * 从世界坐标空间点获取数据集局部空间坐标点
 * @function getLocalPositionListFromWorldPositionListByDataSetKey
 * @param {array} list  世界坐标点 [THREE.Vector3,[x,y,z]]
 * @param {string} dataSetId  数据集key
 * @return {Array} 数据集局部坐标点数组 [[x,y,z],[x,y,z]]
 */
viewer3D.getLocalPositionListFromWorldPositionListByDataSetKey([
    new THREE.Vector3(),
    [
        1,
        2,
        3
    ]
], "M123");
```

### getWorldPositionArrayFromLocalPositionArrayByDataSetKey

从数据集的局部坐标空间点获取世界空间坐标点

| 名称     | 说明           | 类型          | 是否必须 | 示例                |
| -------- | -------------- | ------------- | -------- | ------------------- |
| array    | 数据集局部坐标点 | 数组 Array    | 是       | [x,y,z,x,y,z,x,y,z] |
| dataSetId | 数据集 key       | 字符串 string | 是       | M123456             |

| 返回值说明   | 类型       | 示例              |
| ------------ | ---------- | ----------------- |
| 世界坐标数组 | 数组 Array | [[x,y,z],[x,y,z]] |

调用方式：

```javascript
/**
 * 从数据集的局部坐标空间点获取世界空间坐标点
 * @function getWorldPositionArrayFromLocalPositionArrayByDataSetKey
 * @param {array} array  数据集局部坐标点数组 [x,y,z,x,y,z,x,y,z]
 * @param {string} dataSetId  数据集key
 * @return {Array} 世界坐标点数组 [x,y,z,x,y,z,x,y,z]
 */
viewer3D.getWorldPositionArrayFromLocalPositionArrayByDataSetKey([
    1,
    2,
    3,
    4,
    5,
    6
], "M123");
```

### getLocalPositionArrayFromWorldPositionArrayByDataSetKey

从世界坐标空间点获取数据集局部空间坐标点

| 名称     | 说明           | 类型                      | 是否必须 | 示例                |
| -------- | -------------- | ------------------------- | -------- | ------------------- |
| array    | 世界坐标点数组 | 数组 Array 或 对象 object | 是       | [x,y,z,x,y,z,x,y,z] |
| dataSetId | 数据集 key       | 字符串 string             | 是       | M123456             |

| 返回值说明         | 类型       | 示例                 |
| ------------------ | ---------- | -------------------- |
| 数据集局部坐标点数组 | 数组 Array | [x,y,z,x,y,z,x,y,z]] |

调用方式：

```javascript
/**
 * 从世界坐标空间点获取数据集局部空间坐标点
 * @function getLocalPositionArrayFromWorldPositionArrayByDataSetKey
 * @param {array} array  世界坐标点 [x,y,z,x,y,z,x,y,z]
 * @param {string} dataSetId  数据集key
 * @return {Array} 数据集局部坐标点数组 [x,y,z,x,y,z,x,y,z]
 */
viewer3D.getLocalPositionArrayFromWorldPositionArrayByDataSetKey([
    1,
    2,
    3,
    4,
    5,
    6
], "M123");
```

## 元素操作相关方法

<!-- ### showElementsById(将在 4.10.0 版本移除)

通过元素 id 将元素设置为可见

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为可见，通过id
 * @function showElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.showElementsById("123456", "M123456");
``` -->

### showElementsByKey

通过 key 将元素设置为可见

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为可见，通过key
 * @showElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.showElementsByKey("M123456_123456");
```

<!-- ### hideElementsById(将在 4.10.0 版本移除)

通过 id 将元素设置为不可见

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为不可见，通过id
 * @function hideElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId 元素所属的数据集的Key
 * @return {void}
 */
viewer3D.hideElementsById("123456", "M123456");
``` -->

### hideElementsByKey

通过 key 将元素设置为不可见

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为不可见，通过key
 * @hideElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.hideElementsByKey("M123456_123456");
```

### activateElementsByKey

将指定的元素设置为有效状态,比如默认被失效的“房间”类型的元素。有效状态的元素才可以进行显示隐藏高亮上色等操作

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为有效状态，通过key
 * @activateElementsByKey
 * @param {array|string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.activateElementsByKey("M123456_123456");
```

### deactivateElementsByKey

将指定的元素设置为无效状态，（只能通过对应接口复原） 通过 key。 Engine.DefaultInvisibleComponentType 中的类型会默认失效

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为无效状态，（只能通过对应接口复原） 通过key
 * @deactivateElementsByKey
 * @param {array|string} key  元素key数组或元素key
 * @return {void}
 */

viewer3D.deactivateElementsByKey("M123456_123456");
```

### getInvisibleComponentList

获取隐藏的元素 key，（不包括失活状态的元素）

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明    | 类型  | 示例         |
| ------------- | ----- | ------------ |
| 元素 key 数组 | array | ["M123_456"] |

调用方式：

```javascript
/**
 * 获取隐藏的元素key（不包括失活状态的元素）
 * @function getInvisibleComponentList
 * @return {array} 元素key数组
 */
viewer3D.getInvisibleComponentList();
```

### getInactivatedComponentList

获取处于失活状态的元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明    | 类型  | 示例         |
| ------------- | ----- | ------------ |
| 元素 key 数组 | array | ["M123_456"] |

调用方式：

```javascript
/**
 * 获取处于失活状态的元素
 * @function getInactivatedComponentList
 * @return {array} 元素key数组
 */
viewer3D.getInactivatedComponentList();
```

### hideAllElements

隐藏所有元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 隐藏所有元素
 * @hideAllElements
 * @return {void}
 */
viewer3D.hideAllElements();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| 隐藏所有元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/showorhide`)" href="">去体验</a> |

### showAllElements

显示所有元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 显示所有元素
 * @showAllElements
 * @return {void}
 */
viewer3D.showAllElements();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| 显示所有元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/showorhide`)" href="">去体验</a> |

<!-- ### highlightElementsById(将在 4.10.0 版本移除)

通过 id 将元素设置为高亮

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为高亮，通过id
 * @function highlightElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string}  dataSetId 元素所属的数据集的Key
 * @return {void}
 */
viewer3D.highlightElementsById("123456", "M123456");
``` -->

### highlightElementsByKey

通过 key 将元素设置为高亮

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为高亮，通过key
 * @highlightElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.highlightElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 高亮     | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/highlightElementsByKey`)" href="">去体验</a> |

### addHighlightElementsByKey

通过 key 将元素添加到高亮列表

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素添加为高亮，通过key
 * @addHighlightElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.addHighlightElementsByKey("M123456_123456");
```

<!-- ### closeHighlightElementsById(将在 4.10.0 版本移除)

通过 id 将元素设置为不高亮

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为不高亮，通过id
 * @function closeHighlightElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string}  dataSetId 元素所属的数据集的Key
 * @return {void}
 */
viewer3D.closeHighlightElementsById("123456", "M123456");
``` -->

### closeHighlightElementsByKey

通过 key 将元素设置为不高亮

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为不高亮，通过key
 * @closeHighlightElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.closeHighlightElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 取消高亮 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/highlightElementsByKey`)" href="">去体验</a> |

### getHighlightElementsKey

获取高亮的元素的 key

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明      | 类型       | 示例         |
| --------------- | ---------- | ------------ |
| 元素的 key 数组 | 数组 Array | ["M123_123"] |

调用方式：

```javascript
/**
 * 获取高亮的元素的key
 * @function getHighlightElementsKey
 * @return {Array} 元素的key数组
 */
viewer3D.getHighlightElementsKey();
```

### clearHighlightList

清空高亮列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 清空高亮列表
 * @function clearHighlightList
 * @return {void}
 */
viewer3D.clearHighlightList();
```

<!-- ### getHighlightElements(移除)

获取高亮的元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 获取高亮的元素对象
 * @function getHighlightElements
 * @return {Array} 元素的数组
 */
viewer3D.getHighlightElements();
``` -->

### setElementsOpacityState

设置元素显示状态(透明、不透明)

| 名称  | 说明          | 类型                                  | 是否必须 | 示例                                   |
| ----- | ------------- | ------------------------------------- | -------- | -------------------------------------- |
| keys  | 元素 key 集合 | 数组 Array                            | 是       | [111,222]                              |
| state | 状态          | 枚举字符串 Engine.EnumTransparentState | 是       | Engine.EnumTransparentState.TRANSLUCENT |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置元素显示状态(透明、不透明)
 * @setElementsOpacityState
 * @param {array} keys 元素 Id 集合
 * @param {Engine.EnumTransparentState} state 元素显示状态
 * @return {void}
 */
viewer3D.setElementsOpacityState([111], Engine.EnumTransparentState.TRANSLUCENT);
```

<!-- ### transparentElementsById(将在 4.10.0 版本移除)

通过 id 将元素设置为透明

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为透明，通过id
 * @function transparentElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.transparentElementsById("123456", "M123456");
``` -->

### transparentElementsByKey

通过 key 将元素设置为透明

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为透明，通过key
 * @transparentElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.transparentElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称   | 示例地址                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| 透明化元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/frozenAndTransparent`)" href="">去体验</a> |

### transparentOtherElementsByKey

将指定元素之外的其他元素设置为透明，通过 key

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定元素之外的其他元素设置为透明，通过key
 * @transparentOtherElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.transparentOtherElementsByKey("M123456_123456");
```

### transparentAllElements

透明所有元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 透明所有元素
 * @function transparentAllElements
 * @return {void}
 */
viewer3D.transparentAllElements();
```

### getTransparentComponentList

获取半透明(冻结)的元素

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明    | 类型  | 示例         |
| ------------- | ----- | ------------ |
| 元素 key 数组 | array | ["M123_456"] |

调用方式：

```javascript
/**
 * 获取半透明(冻结)的元素
 * @function getTransparentComponentList
 * @return {array} 元素key数组
 */
viewer3D.getTransparentComponentList();
```

<!-- ### closeTransparentElementsById(将在 4.10.0 版本移除)

通过 id 将指定的元素的透明度设置为原始状态

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素的透明度设置为原始状态，通过id
 * @function closeTransparentElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.closeTransparentElementsById("123456", "M123456");
``` -->

### closeTransparentElementsByKey

通过 key 将指定的元素的透明度设置为原始状态

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素的透明度设置为原始状态，通过key
 * @function  closeTransparentElementsByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.closeTransparentElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称       | 示例地址                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 初始化透明状态 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/frozenAndTransparent`)" href="">去体验</a> |

### clearTransparentList

清理透明数据集和元素列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 清理透明数据集和元素列表
 * @function clearTransparentList
 * @return {void}
 */
viewer3D.clearTransparentList();
```

### clearComponentTransparentList

清理透明元素列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型  | 示例  |
|-------|-----|-----|
| 无     | 无   | 无   |

调用方式：

```javascript
/**
 * 清理透明元素列表
 * @function clearComponentTransparentList
 * @return {void}
 */
viewer3D.clearComponentTransparentList();
```

<!-- ### colorfulElementsById(将在 4.10.0 版本移除)

通过 id 为元素设置颜色

| 名称     | 说明     | 类型                                     | 是否必须 | 示例                |
| -------- | -------- | ---------------------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array               | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string                            | 是       | M123456             |
| color    | 颜色     | 字符串 string 值域(#000000-#ffffff)      | 是       | #00ff00             |
| opacity  | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度) | 否       | 0.50                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为变色，通过id
 * @function colorfulElementsById
 * @param {array/string} ids 元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @param {number}  color  要设置的颜色，范围 0x000000-0xFFFFFF  16进制
 * @param {number} opacity  要设置的不透明度(默认为1)，范围 0-1  10进制
 * @return {void}
 */
viewer3D.colorfulElementsById("123456", "M123456", 0x00ff00, 0.5);
``` -->

### colorfulElementsByKey

通过 key 为元素设置颜色

| 名称    | 说明     | 类型                                     | 是否必须 | 示例                                        |
| ------- | -------- | ---------------------------------------- | -------- | ------------------------------------------- |
| key     | 元素 key | 字符串 string 或数组 Array               | 是       | M123456_123456 或 [M123456_123,M123456_456] |
| color   | 颜色     | 数字 number 值域(0x000000-0xffffff)      | 是       | 0x00ff00                                    |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度) | 否       | 0.50                                        |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为变色，通过key
 * @colorfulElementsByKey
 * @param {array/string} key 元素key数组或元素key
 * @param {number}  color  要设置的颜色，范围 0x000000-0xFFFFFF  16进制
 * @param {number} opacity  要设置的不透明度(默认为1)，范围 0-1  10进制
 * @return {void}
 */
viewer3D.colorfulElementsByKey("M123456_123456", 0x00ff00, 1);
```

<!-- ### closeColorfulElementsById(将在 4.10.0 版本移除)

通过 id 将指定的元素的颜色设置为原始状态

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素取消变色，通过Id
 * @closeColorfulElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.closeColorfulElementsById("123456", "M123456");
``` -->

### closeColorfulElementsByKey

通过 key 将指定的元素的颜色设置为原始状态

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素取消变色，通过Key
 * @closeColorfulElementsByKey
 * @param {array/string} key 元素id数组或元素id
 * @return {void}
 */
viewer3D.closeColorfulElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                     |
|------|--------------------------------------------------------------------------------------------------------------------------|
| 颜色变化 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/colorfulElementsByKey`)" href="">去体验</a> |

### clearColorfulList

取消所有元素的变色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消所有元素的变色
 * @clearColorfulList
 * @return {void}
 */
viewer3D.clearColorfulList();
```

<!-- ### wireFrameElementsById(将在 4.10.0 版本移除)

通过 id 将元素设置为线框

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为线框，通过id
 * @function wireFrameElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.wireFrameElementsById("123456", "M123456");
``` -->

### wireFrameElementsByKey

通过 key 为元素设置为线框模式

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为线框，通过key
 * @wireFrameElementsByKey
 * @param {array/string} keys  元素key数组或元素key
 * @return {void}
 */
viewer3D.wireFrameElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称   | 示例地址                                                                                                                      |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 线框化元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/wireFrameElementsByKey`)" href="">去体验</a> |

<!-- ### closeWireFrameElementsById(将在 4.10.0 版本移除)

通过 id 将指定的元素的线框模式设置为原始状态

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素取消线框，通过id
 * @function closeWireFrameElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.closeWireFrameElementsById("123456", "M123456");
``` -->

### closeWireFrameElementsByKey

通过 key 将指定的元素的线框模式设置为原始状态

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素取消线框，通过key
 * @function closeColorfulElementsByKey
 * @param {array/string} keys  元素key数组或元素key
 * @return {void}
 */
viewer3D.closeWireFrameElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称       | 示例地址                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 取消线框化元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/wireFrameElementsByKey`)" href="">去体验</a> |

<!-- ### isolateElementsById(将在 4.10.0 版本移除)

通过元素 id 将指定的元素隔离，即仅显示隔离的元素

| 名称     | 说明                                              | 类型                       | 是否必须 | 示例                |
| -------- | ------------------------------------------------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id                                           | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key                                          | 字符串 string              | 是       | M123456             |
| state    | 元素状态 true 为隐藏，false 为略微可见，默认 true | 布尔值 boolean             | 否       | true                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素隔离，通过id
 * @function isolateElementsById
 * @param {array/string} ids  元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @param {boolean} state  元素状态，true为隐藏，false为略微可见，默认true
 * @return {void}
 */
viewer3D.isolateElementsById("123456", "M123456", true);
``` -->

### isolateElementsByKey

通过元素 key 将指定的元素隔离，即仅显示隔离的元素

| 名称  | 说明                                              | 类型                       | 是否必须 | 示例                                        |
| ----- | ------------------------------------------------- | -------------------------- | -------- | ------------------------------------------- |
| key   | 元素 key                                          | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |
| state | 元素状态 true 为隐藏，false 为略微可见，默认 true | 布尔值 boolean             | 否       | true                                        |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素隔离，通过key
 * @isolateElementsByKey
 * @param {array/string} key 元素key数组或元素key
 * @param {boolean} state  元素状态，true为隐藏，false为略微可见，默认true
 * @return {void}
 */
viewer3D.isolateElementsByKey("M123456_123456", true);
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------------- |
| 隔离元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/isolateElementsByKey`)" href="">去体验</a> |

<!-- ### closeIsolateElementsById(将在 4.10.0 版本移除)

将指定的元素从隔离列表中移除，如果移除之后列表为空，那么显示所有元素

| 名称     | 说明     | 类型                       | 是否必须 | 示例                |
| -------- | -------- | -------------------------- | -------- | ------------------- |
| ids      | 元素 id  | 字符串 string 或数组 Array | 是       | 123456 或 [123,456] |
| dataSetId | 数据集 Key | 字符串 string              | 是       | M123456             |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素从隔离列表中移除，通过id
 * @function closeIsolateElementsById
 * @param {array/string}  ids 元素id数组或元素id
 * @param {string} dataSetId  元素所属的数据集的Key
 * @return {void}
 */
viewer3D.closeIsolateElementsById("123456", "M123456");
``` -->

### closeIsolateElementsByKey

将指定的元素从隔离列表中移除，如果移除之后列表为空，那么显示所有元素

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素从隔离列表中移除，通过key
 * @closeIsolateElementsByKey
 * @param {array/string}  key 元素key数组或元素key
 * @return {void}
 */
viewer3D.closeIsolateElementsByKey("M123456_123456");
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 取消隔离元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/isolateElementsByKey`)" href="">去体验</a> |

### clearIsolation

取消所有元素的隔离

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消所有元素隔离
 * @clearIsolation
 * @return {void}
 */
viewer3D.clearIsolation();
```

### disableElementsSelectionByKey

将指定的元素设置为不可选中

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为不可选中
 * @function disableElementsSelectionByKey
 * @param {array/string}  key 元素key数组或元素key
 * @return {void}
 */
viewer3D.disableComponentsSelectionByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| 冻结元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/frozenAndTransparent`)" href="">去体验</a> |

### enableComponentsSelectionByKey

将指定的元素设置为可选中

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的元素设置为可选中
 * @function enableComponentsSelectionByKey
 * @param {array/string}  key 元素key数组或元素key
 * @return {void}
 */
viewer3D.enableComponentsSelectionByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| 取消冻结 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/frozenAndTransparent`)" href="">去体验</a> |

### clearDisableSelectionList

清理不可选中的元素列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

调用方式：

```javascript
/**
 * 清理不可选中的元素列表
 * @function clearDisableSelectionList
 * @return {void}
 */
viewer3D.clearDisableSelectionList();
```

### setBlinkByElementIds

设置元素闪烁

| 名称     | 说明                       | 类型         | 是否必须 | 示例                     |
| -------- | -------------------------- | ------------ | -------- | ------------------------ |
| key      | 元素 key,或者元素 key 数组 | string/array | 是       | "M12345"                 |
| color    | 元素颜色透明度值           | Engine.Color  | 是       | new Engine.Color(1,0,0,1) |
| interval | 闪烁间隔，毫秒为单位       | num          | 是       | 1000                     |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
viewer3D.setBlinkByElementIds(["M1234_234936"], new Engine.Color(1, 0, 0, 1), 1000);
```

### closeBlinkByElementIds

关闭元素闪烁

| 名称 | 说明                       | 类型         | 是否必须 | 示例     |
| ---- | -------------------------- | ------------ | -------- | -------- |
| key  | 元素 key,或者元素 key 数组 | string/array | 是       | "M12345" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 关闭元素闪烁
 * @function closeBlinkByElementIds
 * @return {void}
 */
viewer3D.closeBlinkByElementIds(["M1234_234936"]);
```

### clearBlinkList

清除所有元素闪烁

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 清除所有元素闪烁
 * @function clearBlinkList
 * @return {void}
 */
viewer3D.clearBlinkList();
```

## 吸附功能相关方法

### initAdsorbControl

初始化吸附控件，该方法只需要初始化一次

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

调用方式：

```js
//初始化吸附控件(只需要初始化一次)
viewer3D.initAdsorbControl();
```

### enableAdsorbControl

开启吸附功能

| 参数名称 | 说明             | 类型    | 是否必须 | 示例 |
| -------- | ---------------- | ------- | -------- | ---- |
| value    | 是否开启吸附功能 | Boolean | 否       | true |

调用方式

```js
/**
 * 是否开启吸附功能
 * @param {Boolean} value
 * @returns void
 */
viewer3D.enableAdsorbControl(true);
```

## 元素变换相关方法

### translateComponentByKey

对元素进行平移操作

| 参数名称       | 说明                           | 类型          | 是否必须 | 示例                |
| -------------- | ------------------------------ | ------------- | -------- | ------------------- |
| key            | 元素 key                       | 字符串 string | 是       | M123456_123456      |
| updateCallback | 每次拖拽都调用的回调           | 方法 function | 否       | function(){}        |
| pauseCallback  | 连续拖拽之后松手之后的回调     | 方法 function | 否       | function(){}        |
| options        | 一个有以下参数的对象           | Object        | false    | { isAdsorb：false } |
| isAdsorb       | 是否开启吸附功能，默认为 false | Boolean       | false    | { isAdsorb：false } |

调用方式：

```javascript
/**
 * 对元素进行平移操作
 * @function translateComponentByKey
 * @param {String} key 元素key
 * @param { function } updateCallback 每次拖拽都调用的回调
 * @param { function } pauseCallback 连续拖拽之后松手之后的回调
 * @param { Object}  [options = {}] 一个有以下参数的对象
 * @param { Boolean } [options.isAdsorb = false] 是否开启吸附功能，默认为false
 * @return {void}
 */
viewer3D.translateComponentByKey(
    key,
    function () {
    },
    function () {
    },
    { isAdsorb: false }
);
```

### scaleComponentByKey

对元素进行缩放操作

| 参数名称       | 说明                           | 类型          | 是否必须 | 示例                |
| -------------- | ------------------------------ | ------------- | -------- | ------------------- |
| key            | 元素 key                       | 字符串 string | 是       | M123456_123456      |
| updateCallback | 每次拖拽都调用的回调           | 方法 function | 否       | function(){}        |
| pauseCallback  | 连续拖拽之后松手之后的回调     | 方法 function | 否       | function(){}        |
| options        | 一个有以下参数的对象           | Object        | false    | { isAdsorb：false } |
| isAdsorb       | 是否开启吸附功能，默认为 false | Boolean       | false    | { isAdsorb：false } |

调用方式：

```javascript
/**
 * 对元素进行缩放操作
 * @function scaleComponentByKey
 * @param {String} key 元素key
 * @param { function } updateCallback 每次拖拽都调用的回调
 * @param { function } pauseCallback 连续拖拽之后松手之后的回调
 * @param { Object}  [options = {}] 一个有以下参数的对象
 * @param { Boolean } [options.isAdsorb = false] 是否开启吸附功能，默认为false
 * @return {void}
 */
viewer3D.scaleComponentByKey(
    key,
    function () {
    },
    function () {
    },
    { isAdsorb: false }
);
```

### isometricScaleComponentByKey

对元素进行等比缩放操作

| 参数名称       | 说明                           | 类型          | 是否必须 | 示例                |
| -------------- | ------------------------------ | ------------- | -------- | ------------------- |
| key            | 元素 key                       | 字符串 string | 是       | M123456_123456      |
| updateCallback | 每次拖拽都调用的回调           | 方法 function | 否       | function(){}        |
| pauseCallback  | 连续拖拽之后松手之后的回调     | 方法 function | 否       | function(){}        |
| options        | 一个有以下参数的对象           | Object        | false    | { isAdsorb：false } |
| isAdsorb       | 是否开启吸附功能，默认为 false | Boolean       | false    | { isAdsorb：false } |

调用方式：

```javascript
/**
 * 对元素进行缩放操作
 * @function isometricScaleComponentByKey
 * @param {String} key 元素key
 * @param { function } updateCallback 每次拖拽都调用的回调
 * @param { function } pauseCallback 连续拖拽之后松手之后的回调
 * @param { Object}  [options = {}] 一个有以下参数的对象
 * @param { Boolean } [options.isAdsorb = false] 是否开启吸附功能，默认为false
 * @return {void}
 */
viewer3D.isometricScaleComponentByKey(
    key,
    function () {
    },
    function () {
    },
    { isAdsorb: false }
);
```

### axialScaleComponentByKey

对元素进行等比缩放操作

| 参数名称       | 说明                           | 类型          | 是否必须 | 示例                |
| -------------- | ------------------------------ | ------------- | -------- | ------------------- |
| key            | 元素 key                       | 字符串 string | 是       | M123456_123456      |
| updateCallback | 每次拖拽都调用的回调           | 方法 function | 否       | function(){}        |
| pauseCallback  | 连续拖拽之后松手之后的回调     | 方法 function | 否       | function(){}        |
| options        | 一个有以下参数的对象           | Object        | false    | { isAdsorb：false } |
| isAdsorb       | 是否开启吸附功能，默认为 false | Boolean       | false    | { isAdsorb：false } |

调用方式：

```javascript
/**
 * 对元素进行缩放操作
 * @function axialScaleComponentByKey
 * @param {String} key 元素key
 * @param { function } updateCallback 每次拖拽都调用的回调
 * @param { function } pauseCallback 连续拖拽之后松手之后的回调
 * @param { Object}  [options = {}] 一个有以下参数的对象
 * @param { Boolean } [options.isAdsorb = false] 是否开启吸附功能，默认为false
 * @return {void}
 */
viewer3D.axialScaleComponentByKey(
    key,
    function () {
    },
    function () {
    },
    { isAdsorb: false }
);
```

### rotateComponentByKey

对元素进行旋转操作

| 参数名称       | 说明                                       | 类型          | 是否必须 | 示例                |
| -------------- | ------------------------------------------ | ------------- | -------- | ------------------- |
| key            | 元素 key                                   | 字符串 string | 是       | M123456_123456      |
| updateCallback | 每次拖拽都调用的回调                       | 方法 function | 否       | function(){}        |
| pauseCallback  | 连续拖拽之后松手之后的回调                 | 方法 function | 否       | function(){}        |
| options        | 一个有以下参数的对象                       | Object        | false    | { isAdsorb：false } |
| isAdsorb       | 是否将该对象设置为被吸附对象，默认为 false | Boolean       | false    | { isAdsorb：false } |

调用方式：

```javascript
/**
 * 对元素进行旋转操作
 * @function rotateComponentByKey
 * @param {String} key 元素key
 * @param { function } updateCallback 每次拖拽都调用的回调
 * @param { function } pauseCallback 连续拖拽之后松手之后的回调
 * @param { Object}  [options = {}] 一个有以下参数的对象
 * @param { Boolean } [options.isAdsorb = false] 是否将该对象设置为被吸附对象
 * @param { Boolean } [options.rotateSpace = TransformSpace.WORLD] 当前元素的旋转方式，默认是在世界坐标系下旋转
 * @return {void}
 */
viewer3D.rotateComponentByKey(
    key,
    function () {
    },
    function () {
    },
    {
        isAdsorb: false,
        rotateSpace: Engine.TransformSpace.LOCAL,
    }
);
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| 元素旋转 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/rotateComponentByKey`)" href="">去体验</a> |

### cancelTransformComponent

取消变换元素

| 参数名称    | 说明                 | 类型    | 是否必须 | 示例 |
| ----------- | -------------------- | ------- | -------- | ---- |
| needRestore | 是否需要重置变换状态 | boolean | 否       | true |

调用方式：

```javascript
/**
 * 取消变换
 * @param needRestore 是否需要重置为变换以前的状态，不传或者传false表示不重置
 */
viewer3D.cancelTransformComponent(true);
```

### restoreComponentTransform

只是重置元素的变换，恢复到初始状态，不会取消变换

调用方式：

```javascript
/**
 * 只是重置元素的变换，恢复到初始状态，不会取消变换
 */
viewer3D.restoreComponentTransform();
```

### getComponentLocalMatrixByKey

获取元素的本地矩阵，相对于世界矩阵（worldMatrix）而言

| 参数名称 | 说明     | 类型          | 是否必须 | 示例           |
| -------- | -------- | ------------- | -------- | -------------- |
| key      | 元素 key | 字符串 string | 是       | M123456_123456 |

| 返回值说明 | 类型               | 示例 |
| ---------- | ------------------ | ---- |
| 本地矩阵   | 矩阵 THREE.Matrix4 |      |

调用方式：

```javascript
/**
 * 获取元素的本地矩阵，相对于世界矩阵（worldMatrix）而言
 * @param key 元素的key
 */
var matrix = viewer3D.getComponentLocalMatrixByKey(key);
```

### getComponentWorldMatrixByKey

获取元素的世界矩阵，相对于本地矩阵（matrix）而言

| 参数名称 | 说明     | 类型          | 是否必须 | 示例           |
| -------- | -------- | ------------- | -------- | -------------- |
| key      | 元素 key | 字符串 string | 是       | M123456_123456 |

| 返回值说明 | 类型               | 示例 |
| ---------- | ------------------ | ---- |
| 世界矩阵   | 矩阵 THREE.Matrix4 |      |

调用方式：

```javascript
/**
 * 获取元素的世界矩阵，相对于本地矩阵（matrix）而言
 * @param key 元素的key
 */
var matrix = viewer3D.getComponentWorldMatrixByKey(key);
```

### setComponentLocalMatrixByKey

设置元素的本地矩阵，相对于世界矩阵（matrixWorld）而言

| 参数名称    | 说明     | 类型          | 是否必须 | 示例                                             |
| ----------- | -------- | ------------- | -------- | ------------------------------------------------ |
| key         | 元素 key | 字符串 string | 是       | M123456_123456                                   |
| matrixArray | 矩阵     | 数组 [float]  | 是       | [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] |

| 返回值说明 | 类型    | 示例 |
| ---------- | ------- | ---- |
| 是否成功   | boolean | true |

调用方式：

```javascript
/**
 * 设置元素的本地矩阵，相对于世界矩阵（matrixWorld）而言
 * @param key 元素的key
 * @param matrixArray 矩阵
 */
var matrix = viewer3D.setComponentLocalMatrixByKey(key, matrixArray);
```

### resetComponentMatrix

重置元素的矩阵到数据集加载的初始状态

| 参数名称            | 说明                   | 类型           | 是否必须 | 示例           |
| ------------------- | ---------------------- | -------------- | -------- | -------------- |
| key                 | 元素 key               | 字符串 string  | 是       | M123456_123456 |
| needUpdateSceneBBox | 是否需要更新场景包围盒 | 布尔值 Boolean | 否       | true           |

| 返回值说明 | 类型    | 示例 |
| ---------- | ------- | ---- |
| 是否成功   | boolean | true |

调用方式：

```javascript
/**
 * 重置元素的矩阵到数据集加载的初始状态
 * @function resetComponentMatrix
 * @param {String} key 元素key
 * @param {Boolean} needUpdateSceneBBox 是否需要更新场景包围盒
 */
var matrix = viewer3D.resetComponentMatrix("M123456_123456", true);
```

### increaseComponentTransformControlSize

增大元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等），有最大值

调用方式：

```javascript
/**
 * 增大元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）
 */
viewer3D.increaseComponentTransformControlSize();
```

### decreaseComponentTransformControlSize

减小元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等），有最小值

调用方式：

```javascript
/**
 * 减小元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）
 */
viewer3D.decreaseComponentTransformControlSize();
```

### setComponentTransformControlSize

设置元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）

| 名称 | 说明         | 类型   | 是否必须 | 示例 |
| ---- | ------------ | ------ | -------- | ---- |
| size | 控制器的大小 | number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）
 * @function setComponentTransformControlSize
 * @param {number} size 控制器的大小，默认为1.
 * @return {void}
 */
viewer3D.setComponentTransformControlSize(2);
```

### getComponentTransformControlSize

获取元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明       | 类型   | 示例 |
| ---------------- | ------ | ---- |
| 变换控制器的大小 | number | 1    |

调用方式：

```javascript
/**
 * 获取元素变换控制器的大小（坐标轴的长短、旋转轴的大小等等）
 * @function getComponentTransformControlSize
 * @return {number} 变换控制器的大小
 */
viewer3D.getComponentTransformControlSize();
```

### setComponentTransformSpaceToLocalSpace

设置变换空间为局部的，元素的局部坐标轴会随元素一起变换

调用方式：

```javascript
/**
 * 设置变换空间为局部的，元素的局部坐标轴会随元素一起变换
 */
viewer3D.setComponentTransformSpaceToLocalSpace();
```

### setComponentTransformSpaceToWorldSpace

设置变换空间为世界的，元素的坐标轴不会随元素一起变换

调用方式：

```javascript
/**
 * 设置变换空间为世界的，元素的坐标轴不会随元素一起变换
 */
viewer3D.setComponentTransformSpaceToWorldSpace();
```

### switchComponentTransformSpaceBetweenLocalAndWorld

设置元素变换空间，在局部和世界空间来回切换

调用方式：

```javascript
/**
 * 设置元素变换空间，在局部和世界空间来回切换
 */
viewer3D.switchComponentTransformSpaceBetweenLocalAndWorld();
```

### showComponentTransformOnAxis

显示 axis 轴的变换

| 参数名称 | 说明                       | 类型          | 是否必须 | 示例 |
| -------- | -------------------------- | ------------- | -------- | ---- |
| axis     | 坐标轴的名字，大小写不敏感 | 字符串 string | 是       | 'x'  |

调用方式：

```javascript
/**
 * 显示axis轴的变换
 */
viewer3D.showComponentTransformOnAxis("x");
```

### hideComponentTransformOnAxis

隐藏 axis 轴的变换

| 参数名称 | 说明                       | 类型          | 是否必须 | 示例 |
| -------- | -------------------------- | ------------- | -------- | ---- |
| axis     | 坐标轴的名字，大小写不敏感 | 字符串 string | 是       | 'x'  |

调用方式：

```javascript
/**
 * 隐藏axis轴的变换
 */
viewer3D.hideComponentTransformOnAxis("x");
```

### disableComponentTransform

禁用元素变换，但是变换控制器仍然还在显示

调用方式：

```javascript
/**
 * 禁用元素变换，但是变换控制器仍然还在显示
 */
viewer3D.disableComponentTransform();
```

### enableComponentTransform

重新启用元素变换

调用方式：

```javascript
/**
 * 重新启用元素变换
 */
viewer3D.enableComponentTransform();
```

### getMatrix4FromEuler

从欧拉角获取矩阵

| 名称     | 说明                  | 类型                      | 是否必须       | 示例                                     |
| -------- | --------------------- | ------------------------- | -------------- | ---------------------------------------- |
| euler    | 在 xyz 轴上的旋转角度 | 对象 object 或 数组 array | 是             | {x:1,y:1,z:1}或者[1,1,1]                 |
| position | 旋转中心              | 对象 object 或 数组 array | 否,默认[0,0,0] | {x:1,y:1,z:1}或者[1,1,1]                 |
| order    | 旋转的执行顺序        | 枚举字符串 string         | 否,默认"XYZ"   | 'XYZ', 'YZX', 'ZXY', 'XZY', 'YXZ', 'ZYX' |

| 返回值说明 | 类型          | 示例                |
| ---------- | ------------- | ------------------- |
| 矩阵       | THREE.Matrix4 | new THREE.Matrix4() |

调用方式：

```javascript
/**
 * 从欧拉角获取矩阵
 * @function getMatrix4FromEuler
 * @param {object/array}  euler 在xyz轴上的旋转角度（弧度制）例如：{x:1,y:1,z:1}或者[1,1,1]
 * @param {object/array}  position 旋转中心  例如：{x:1,y:1,z:1}或者[1,1,1]
 * @param {Engine.RotationOrders} order 旋转的执行顺序 可选值 ['XYZ', 'YZX', 'ZXY', 'XZY', 'YXZ', 'ZYX']
 * @return {void}
 */
let m4 = viewer3D.getMatrix4FromEuler(
        {
            x: 1,
            y: 1,
            z: 1,
        },
        [
            1,
            1,
            1
        ],
        "XYZ"
    );
```

### componentApplyMatrix

对元素应用矩阵

| 名称    | 说明      | 类型          | 是否必须 | 示例                |
| ------- | --------- | ------------- | -------- | ------------------- |
| key     | 元素 key  | 字符串 string | 是       | M123456_123456      |
| matrix4 | 4\*4 矩阵 | THREE.Matrix4 | 是       | new THREE.Matrix4() |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 执行是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 对元素应用矩阵
 * @function componentApplyMatrix
 * @param {string}  key 要应用矩阵的元素的key
 * @param {THREE.Matrix4}  matrix4 矩阵
 * @return {void}
 */
let m4 = new THREE.Matrix4();
viewer3D.componentApplyMatrix("M123456_123456", m4);
```

### setComponentMatrix

设置元素的矩阵

| 名称    | 说明      | 类型          | 是否必须 | 示例                |
| ------- | --------- | ------------- | -------- | ------------------- |
| key     | 元素 key  | 字符串 string | 是       | M123456_123456      |
| matrix4 | 4\*4 矩阵 | THREE.Matrix4 | 是       | new THREE.Matrix4() |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 执行是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 设置元素的矩阵
 * @function setComponentMatrix
 * @param {string}  key 设置矩阵的元素的key
 * @param {THREE.Matrix4}  matrix4 矩阵
 * @return {Boolean} 执行是否成功
 */
let m4 = new THREE.Matrix4();
viewer3D.setComponentMatrix("M123456_123456", m4);
```

### setComponentPositionByKey

通过元素 key 设置元素的位置

| 名称     | 说明         | 类型          | 是否必须 | 示例           |
| -------- | ------------ | ------------- | -------- | -------------- |
| key      | 元素的 key   | 字符串 string | 是       | C123456_123456 |
| position | 元素空间位置 | 数组 Array    | 是       | [100,200,300]  |

调用方式：

```javascript
/**
 * 通过元素key设置元素的位置
 * @function setComponentPositionByKey
 * @param key {string} 元素key
 * @param position {array} 元素新的空间位置
 */
viewer3D.setComponentPositionByKey("M123456_123456", [
    100,
    200,
    300
]);
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 移动元素位置 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/setComponentPositionByKey`)" href="">去体验</a> |

### elementsRotate

元素旋转 支持多个元素一起旋转 支持内部元素和外部元素

| 名称          | 说明     | 类型                    | 是否必须 | 示例                     |
| ------------- | -------- | ----------------------- | -------- | ------------------------ |
| elementIds | 元素 key | Array<string> or string | 是       | ['M123456'] or 'M123456' |
| rotateMatrix  | 旋转矩阵 | 矩阵实例 Matrix4        | 是       |                          |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 元素旋转
 * @function elementsRotate
 * @param {Array<string> | string} elementIds
 * @param {Matrix4} rotateMatrix
 * @return {void}
 */
viewer3D.elementsRotate(["M123456"], matrix);
```

### rotateMatrixFromAxes

根据旋转轴获取旋转矩阵 支持内部元素和外部元素

| 名称        | 说明         | 类型             | 是否必须 | 示例                       |
| ----------- | ------------ | ---------------- | -------- | -------------------------- |
| startVector | 旋转轴起始点 | 向量实例 Vector3 | 是       | new THREE.Vector3(0, 0, 1) |
| endVector   | 旋转轴终点   | 向量实例 Vector3 | 是       | new THREE.Vector3(0, 0, 2) |
| rad         | 旋转角度     | 数字 number      | 是       | 1                          |
| clockwise   | 旋转方向     | 布尔值 bool      | 否       | false                      |

| 返回值说明 | 类型    | 示例 |
| ---------- | ------- | ---- |
| 旋转矩阵   | Matrix4 |      |

调用方式：

```javascript
/**
 * 根据旋转轴获取旋转矩阵
 * @function rotateMatrixFromAxes
 * @param {Vector3} startVector
 * @param {Vector3} endVector
 * @param {number} rad
 * @param {boolean} clockwise
 * @return {Matrix4}
 */
let matrix = viewer3D.rotateMatrixFromAxes(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 2), 1, true);
```

### componentCenterFromKey

获取一个元素的中心点 支持内部元素和外部元素

| 名称 | 说明     | 类型          | 是否必须 | 示例      |
| ---- | -------- | ------------- | -------- | --------- |
| key  | 元素 key | 字符串 string | 是       | 'M123456' |

| 返回值说明 | 类型             | 示例                       |
| ---------- | ---------------- | -------------------------- |
| 元素中心点 | 向量实例 Vector3 | new THREE.Vector3(0, 0, 1) |

调用方式：

```javascript
/**
 * 根据元素key获取元素的中心点
 * @function componentCenterFromKey
 * @param {string} key
 * @return {Vector3}
 */
let center = viewer3D.componentCenterFromKey("M123456");
```

## 数据集级别相关操作方法

### showDataSetsByKey

通过 key 将数据集设置为可见

| 名称 | 说明     | 类型                       | 是否必须 | 示例                          |
| ---- | -------- | -------------------------- | -------- | ----------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M1234567] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为可见，通过key
 * @showDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.showDataSetsByKey("M123456");
```

### hideDataSetsByKey

通过 key 将数据集设置为不可见

| 名称 | 说明     | 类型                       | 是否必须 | 示例                          |
| ---- | -------- | -------------------------- | -------- | ----------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M1234567] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为不可见，通过key
 * @hideDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.hideDataSetsByKey("M123456");
```

### hideAllDataSets

隐藏所有数据集

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 隐藏所有数据集
 * @hideAllDataSets
 * @return {void}
 */
viewer3D.hideAllDataSets();
```

### showAllDataSets

显示所有数据集

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 显示所有数据集
 * @showAllDataSets
 * @return {void}
 */
viewer3D.showAllDataSets();
```

### highlightDataSetsByKey

通过 key 将数据集设置为高亮

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为高亮，通过key
 * @highlightDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.highlightDataSetsByKey("M123456_123456");
```

### addHighlightDataSetsByKey

通过 key 将数据集添加到高亮列表

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集添加为高亮，通过key
 * @addHighlightDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.addHighlightDataSetsByKey("M123456_123456");
```

### closeHighlightDataSetsByKey

通过 key 将数据集设置为不高亮

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为不高亮，通过key
 * @closeHighlightDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.closeHighlightDataSetsByKey("M123456_123456");
```

### getHighlightDataSetsKey

获取高亮的数据集的 key

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明      | 类型       | 示例     |
| --------------- | ---------- | -------- |
| 数据集的 key 数组 | 数组 Array | ["M123"] |

调用方式：

```javascript
/**
 * 获取高亮的数据集的key
 * @function getHighlightDataSetsKey
 * @return {Array} 元素的id数组
 */
viewer3D.getHighlightDataSetsKey();
```

### clearDataSetHighlightList

清空数据集高亮列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 清空数据集高亮列表
 * @function clearDataSetHighlightList
 * @return {void}
 */
viewer3D.clearDataSetHighlightList();
```

### transparentDataSetsByKey

通过 key 将数据集设置为透明

| 名称        | 说明                                               | 类型                       | 是否必须 | 示例                         |
| ----------- | -------------------------------------------------- | -------------------------- | -------- | ---------------------------- |
| key         | 数据集 key                                           | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M123456] |
| originColor | 是否基于原始材质透明,true 为开启                   | boolean                    | 否       | true                         |
| opacity     | 基于原始材质透明时，数据集的透明度值 0-1，默认值 0.5 | float                      | 否       | 0.5                          |

调用方式：

```javascript
/**
 * 将指定的数据集设置为透明，通过key
 * @transparentDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @param {boolean} [originColor]  是否基于原始材质透明,true为开启,false或者无参数则表示基于engine内部单色材质透明
 * @param {float} [opacity]  基于原始材质透明时，数据集的透明度值0-1
 * @return {void}
 */
viewer3D.transparentDataSetsByKey("M123456", true, 0.3);
```

### transparentOtherDataSetsByKey

将指定数据集之外的其他数据集设置为透明，通过 key

| 名称        | 说明                                               | 类型                       | 是否必须 | 示例                         |
| ----------- | -------------------------------------------------- | -------------------------- | -------- | ---------------------------- |
| key         | 数据集 key                                           | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M123456] |
| originColor | 是否基于原始材质透明,true 为开启                   | boolean                    | 否       | true                         |
| opacity     | 基于原始材质透明时，数据集的透明度值 0-1，默认值 0.5 | float                      | 否       | 0.5                          |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定数据集之外的其他数据集设置为透明，通过key
 * @transparentOtherDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @param {boolean} [originColor]   是否基于原始材质透明,true为开启,false或者无参数则表示基于engine内部单色材质透明
 * @param {float} [opacity]  基于原始材质透明时，数据集的透明度值0-1
 * @return {void}
 */
viewer3D.transparentOtherDataSetsByKey("M123456_123456");
```

### transparentAllDataSets

透明所有数据集

| 名称        | 说明                                               | 类型    | 是否必须 | 示例 |
| ----------- | -------------------------------------------------- | ------- | -------- | ---- |
| originColor | 是否基于原始材质透明,true 为开启                   | boolean | 否       | true |
| opacity     | 基于原始材质透明时，数据集的透明度值 0-1，默认值 0.5 | float   | 否       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 透明所有数据集
 * @function transparentAllDataSets
 * @param {boolean} [originColor]   是否基于原始材质透明,true为开启,false或者无参数则表示基于engine内部单色材质透明
 * @param {float} [opacity]  基于原始材质透明时，数据集的透明度值0-1
 * @return {void}
 */
viewer3D.transparentAllDataSets();
```

### closeTransparentDataSetsByKey

将指定的数据集的透明度设置为原始状态，通过 key

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集的透明度设置为原始状态，通过key
 * @function  closeTransparentDataSetsByKey
 * @param {array/string} key  数据集key数组或数据集key
 * @return {void}
 */
viewer3D.closeTransparentDataSetsByKey("M123456_123456");
```

### clearDataSetTransparentList

清理透明数据集列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 清理透明数据集列表
 * @function clearDataSetTransparentList
 * @return {void}
 */
viewer3D.clearDataSetTransparentList();
```

### colorfulDataSetsByKey

通过 key 为数据集设置颜色

| 名称    | 说明     | 类型                                     | 是否必须 | 示例                                        |
| ------- | -------- | ---------------------------------------- | -------- | ------------------------------------------- |
| key     | 数据集 key | 字符串 string 或数组 Array               | 是       | M123456_123456 或 [M123456_123,M123456_456] |
| color   | 颜色     | 数字 number 值域(0x000000-0xffffff)      | 是       | 0x00ff00                                    |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度) | 否       | 0.50                                        |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为变色，通过key
 * @colorfulDataSetsByKey
 * @param {array/string} key 数据集key数组或数据集key
 * @param {number}  color  要设置的颜色，范围 0x000000-0xFFFFFF  16进制
 * @param {number} opacity  要设置的不透明度(默认为1)，范围 0-1  10进制
 * @return {void}
 */
viewer3D.colorfulDataSetsByKey("M123456_123456", 0x00ff00, 1);
```

### closeColorfulDataSetsByKey

通过 key 将指定的数据集的颜色设置为原始状态

| 名称 | 说明     | 类型                       | 是否必须 | 示例                         |
| ---- | -------- | -------------------------- | -------- | ---------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M123456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集取消变色，通过Key
 * @closeColorfulDataSetsByKey
 * @param {array/string} key 数据集key数组或数据集key
 * @return {void}
 */
viewer3D.closeColorfulDataSetsByKey("M123456");
```

### clearDataSetColorfulList

取消所有数据集的变色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消所有数据集的变色
 * @clearDataSetColorfulList
 * @return {void}
 */
viewer3D.clearDataSetColorfulList();
```

### isolateDataSetsByKey

通过数据集 key 将指定的数据集隔离，即仅显示隔离的数据集

| 名称  | 说明                                              | 类型                       | 是否必须 | 示例                                        |
| ----- | ------------------------------------------------- | -------------------------- | -------- | ------------------------------------------- |
| key   | 数据集 key                                          | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |
| state | 数据集状态 true 为隐藏，false 为略微可见，默认 true | 布尔值 boolean             | 否       | true                                        |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集隔离，通过key
 * @isolateDataSetsByKey
 * @param {array/string} key 数据集key数组或数据集key
 * @param {boolean} state  数据集状态，true为隐藏，false为略微可见，默认true
 * @return {void}
 */
viewer3D.isolateDataSetsByKey("M123456_123456", true);
```

### closeIsolateDataSetsByKey

将指定的数据集从隔离列表中移除

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集从隔离列表中移除，通过key
 * @closeIsolateDataSetsByKey
 * @param {array/string}  key 数据集key数组或数据集key
 * @return {void}
 */
viewer3D.closeIsolateDataSetsByKey("M123456_123456");
```

### clearDataSetIsolation

取消所有数据集的隔离

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消所有数据集隔离
 * @clearDataSetIsolation
 * @return {void}
 */
viewer3D.clearDataSetIsolation();
```

### disableDataSetsSelectionByKey

将指定的数据集设置为不可选中

| 名称 | 说明     | 类型                       | 是否必须 | 示例                        |
| ---- | -------- | -------------------------- | -------- | --------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M12345] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为不可选中
 * @function disableDataSetsSelectionByKey
 * @param {array/string}  key 数据集key数组或数据集key
 * @return {void}
 */
viewer3D.disableDataSetsSelectionByKey("M123456");
```

### enableDataSetsSelectionByKey

将指定的数据集设置为可选中

| 名称 | 说明     | 类型                       | 是否必须 | 示例                        |
| ---- | -------- | -------------------------- | -------- | --------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456 或 [M123456,M12345] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将指定的数据集设置为可选中
 * @function enableDataSetsSelectionByKey
 * @param {array/string}  key 数据集key数组或数据集key
 * @return {void}
 */
viewer3D.enableDataSetsSelectionByKey("M123456");
```

### setDataSetMatrix

设置指定的数据集的矩阵，该操作会覆盖原始数据，请谨慎操作

| 名称     | 说明          | 类型          | 是否必须 | 示例                |
| -------- | ------------- | ------------- | -------- | ------------------- |
| dataSetId | 数据集 key      | 字符串 string | 是       | "M123456"           |
| matrix   | 4\*4 转换矩阵 | 对象 Matrix4  | 是       | new THREE.Matrix4() |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置指定的数据集的矩阵，该操作会覆盖原始数据，请谨慎操作
 * @setDataSetMatrix
 * @param {string}  dataSetId 数据集key
 * @param {THREE.Matrix4}  matrix 4*4转换矩阵
 * @return {void}
 */
viewer3D.setDataSetMatrix("M123456", new THREE.Matrix4());
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| 设置数据集位置 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/setModalmatrix`)" href="">去体验</a> |

### applyDataSetMatrix

应用指定的数据集的矩阵

| 名称     | 说明          | 类型          | 是否必须 | 示例                |
| -------- | ------------- | ------------- | -------- | ------------------- |
| dataSetId | 数据集 key      | 字符串 string | 是       | "M123456"           |
| matrix   | 4\*4 转换矩阵 | 对象 Matrix4  | 是       | new THREE.Matrix4() |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 应用指定的数据集的矩阵（当前数据集矩阵乘参数矩阵）
 * @applyDataSetMatrix
 * @param {string}  dataSetId 数据集key
 * @param {THREE.Matrix4}  matrix 4*4转换矩阵
 * @return {void}
 */
viewer3D.applyDataSetMatrix("M123456", new THREE.Matrix4());
```

### getDataSetMatrix

获取指定的数据集的矩阵的拷贝

| 名称     | 说明     | 类型          | 是否必须 | 示例      |
| -------- | -------- | ------------- | -------- | --------- |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123456" |

| 返回值说明    | 类型         | 示例                |
| ------------- | ------------ | ------------------- |
| 4\*4 转换矩阵 | 对象 Matrix4 | new THREE.Matrix4() |

调用方式：

```javascript
/**
 * 获取指定的数据集的矩阵的拷贝
 * @getDataSetMatrix
 * @param {string}  dataSetId 数据集key
 * @return {THREE.Matrix4} 4*4转换矩阵
 */
var matrix = viewer3D.getDataSetMatrix("M123456");
```

### setDataSetMatrixFromTransform

通过坐标，旋转，缩放变换参数设置数据集矩阵，该操作会覆盖数据集的原始数据

| 名称                 | 说明               | 类型             | 是否必须 | 示例                       |
| -------------------- | ------------------ | ---------------- | -------- | -------------------------- |
| dataSetId             | 数据集 key           | 字符串 string    | 是       | "M123456"                  |
| transform            | 数据集变换的坐标参数 | Object           | 否       | {}                         |
| transform.position   | 保存变换结果的对象 | THREE.Vector3    | 否       | new THREE.Vector3()        |
| transform.quaternion | 数据集变换的旋转参数 | THREE.Quaternion | 否       | new THREE.Quaternion()     |
| transform.scale      | 数据集变换的缩放参数 | THREE.Vector3    | 否       | new THREE.Vector3(1, 1, 1) |

调用方式：

```javascript
let transformObject = {
    position: new THREE.Vector3(10, 10, 10),
    quaternion: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
};
viewer3D.setDataSetMatrixFromTransform("123123", transformObject);
```

### getTransformByDataSetKey

根据数据集 key，获取数据集的变换参数，即坐标，旋转，缩放值

| 名称                 | 说明               | 类型             | 是否必须 | 示例                       |
| -------------------- | ------------------ | ---------------- | -------- | -------------------------- |
| dataSetId             | 数据集 key           | 字符串 string    | 是       | "M123456"                  |
| transform            | 保存结果的对象     | Object           | 否       | {}                         |
| transform.position   | 保存坐标结果的对象 | THREE.Vector3    | 否       | new THREE.Vector3()        |
| transform.quaternion | 保存旋转结果的对象 | THREE.Quaternion | 否       | new THREE.Quaternion()     |
| transform.scale      | 保存缩放结果的对象 | THREE.Vector3    | 否       | new THREE.Vector3(1, 1, 1) |

调用方式：

```javascript
//创建保存结果的对象
let transformObject = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    scale: new THREE.Vector3(1, 1, 1),
};
//数据集的坐标，旋转，缩放值会报存在transformObject对象中
viewer3D.getTransformByDataSetKey("123123", transformObject);
```

### overturnYAndZaxis

基于原点翻转数据集的 Y 轴和 Z 轴（针对建模时 Y 轴向上的数据集）

| 名称     | 说明     | 类型          | 是否必须 | 示例      |
| -------- | -------- | ------------- | -------- | --------- |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123456" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 基于原点翻转数据集的Y轴和Z轴（针对建模时Y轴向上的数据集）
 * @overturnYAndZaxis
 * @param {string}  dataSetId 数据集key
 * @return {void}
 */
viewer3D.overturnYAndZaxis("M123456");
```

### translateDataSet

整体移动数据集，会出现辅助箭头

| 名称     | 说明     | 类型          | 是否必须 | 示例      |
| -------- | -------- | ------------- | -------- | --------- |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123456" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 整体移动数据集
 * @param {string} dataSetId 数据集key
 * @return {void}
 */
viewer3D.translateDataSet("M123456");
```

### rotateDataSet

整体旋转数据集，会出现辅助箭头

| 名称     | 说明     | 类型          | 是否必须 | 示例      |
| -------- | -------- | ------------- | -------- | --------- |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123456" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 整体旋转数据集
 * @param {string} dataSetId 数据集key
 * @return {void}
 */
viewer3D.rotateDataSet("M123456");
```

## 离散(爆炸、分解)相关方法

### modelsExplosion

通过 key 将指定的数据集离散（爆炸）

| 名称                   | 说明             | 类型                        | 是否必须                       | 示例                                                               |
| ---------------------- | ---------------- | --------------------------- | ------------------------------ | ------------------------------------------------------------------ |
| [options]              | 参数对象         | 对象 object                 | 是                             | {dataSetId:["123"],coefficientX: 1,coefficientY: 1,coefficientZ: 5} |
| [options.dataSetId]     | 数据集 key         | 字符串 string 或数组 Arrayy | 是                             | M123456_123456 或 [M123456_123,M123456_456]                        |
| [options.coefficientX] | x 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                  |
| [options.coefficientY] | y 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                  |
| [options.coefficientZ] | z 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                  |
| [options.center]       | 数据集离散的中心   | 数组 Array                  | 否(默认为所有场景的包围盒中心) | [100,220,300]                                                      |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

**demo 示例**

| 示例名称 | 示例地址                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------- |
| 数据集爆炸 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/modelExplosion`)" href="">去体验</a> |

调用方式：

```javascript
/**
 * 数据集离散
 * @function modelsExplosion
 * @param {object} [options] 参数对象
 * @param {array} [options.dataSetId] 要要离散的数据集key数组或数据集key
 * @param {number} [options.coefficientX] x轴上的离散系数，新的x轴数值为数据集中元素到center的距离乘系数。默认系数为1，即保持原始位置不变
 * @param {number} [options.coefficientY] y轴上的离散系数，新的y轴数值为数据集中元素到center的距离乘系数。默认系数为1，即保持原始位置不变
 * @param {number} [options.coefficientZ] z轴上的离散系数，新的z轴数值为数据集中元素到center的距离乘系数。默认系数为1，即保持原始位置不变
 * @param {array} [options.center] 数据集离散的中心 默认为所有场景的包围盒中心
 * @return {void}
 */
viewer3D.modelsExplosion({
    dataSetId: ["123"],
    coefficientX: 1,
    coefficientY: 1,
    coefficientZ: 5,
});
```

### closeDataSetsExplosion

通过 key 将指定的数据集内所有元素的位置复原

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 数据集 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 关闭元素离散
 * @function closeDataSetsExplosion
 * @param {array/string}  keys 数据集key或数据集key数组
 * @return {void}
 */
viewer3D.closeDataSetsExplosion("M123456_123456");
```

### elementsExplosion

通过 key 将指定的元素离散（爆炸）

| 名称                   | 说明             | 类型                        | 是否必须                       | 示例                                                                   |
| ---------------------- | ---------------- | --------------------------- | ------------------------------ | ---------------------------------------------------------------------- |
| [options]              | 参数对象         | 对象 object                 | 是                             | {elementId:["123"],coefficientX: 1,coefficientY: 1,coefficientZ: 5} |
| [options.elementId] | 元素 key         | 字符串 string 或数组 Arrayy | 是                             | M123456_123456 或 [M123456_123,M123456_456]                            |
| [options.coefficientX] | x 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                      |
| [options.coefficientY] | y 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                      |
| [options.coefficientZ] | z 轴上的离散系数 | 数字 number                 | 否(默认为 1)                   | 1                                                                      |
| [options.offsetX]      | x 轴上的偏移距离 | 数字 number                 | 否(默认为 0)                   | 0                                                                      |
| [options.offsetY]      | y 轴上的偏移距离 | 数字 number                 | 否(默认为 0)                   | 0                                                                      |
| [options.offsetZ]      | z 轴上的偏移距离 | 数字 number                 | 否(默认为 0)                   | 0                                                                      |
| [options.center]       | 数据集离散的中心   | 数组 Array                  | 否(默认为所有场景的包围盒中心) | [100,220,300]                                                          |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 元素离散
 * @function elementsExplosion
 * @param {object} [options] 参数对象
 * @param {number} [options.coefficientX] x轴上的离散系数，新的x轴数值为数据集中元素到center的距离乘系数+偏移。默认系数为1，即保持原始位置不变
 * @param {number} [options.coefficientY] y轴上的离散系数，新的y轴数值为数据集中元素到center的距离乘系数+偏移。默认系数为1，即保持原始位置不变
 * @param {number} [options.coefficientZ] z轴上的离散系数，新的z轴数值为数据集中元素到center的距离乘系数+偏移。默认系数为1，即保持原始位置不变
 * @param {number} [options.offsetX] x轴上的偏移距离，新的x轴数值为数据集中元素到center的距离乘系数+偏移。默认值为0，即保持原始位置不变
 * @param {number} [options.offsetY] y轴上的偏移距离，新的y轴数值为数据集中元素到center的距离乘系数+偏移。默认值为0，即保持原始位置不变
 * @param {number} [options.offsetZ] z轴上的偏移距离，新的z轴数值为数据集中元素到center的距离乘系数+偏移。默认值为0，即保持原始位置不变
 * @param {array} [options.center] 数据集离散的中心 默认为所有场景的包围盒中心
 * @return {void}
 */
viewer3D.elementsExplosion({
    elementId: ["123"],
    coefficientX: 1,
    coefficientY: 1,
    coefficientZ: 5,
});
```

### closeComponentsExplosion

通过 key 将指定的元素的位置复原

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 关闭元素离散
 * @function closeComponentsExplosion
 * @param {array/string}  keys 元素key数组或元素key
 * @return {void}
 */
viewer3D.closeComponentsExplosion("M123456_123456");
```

## 相机、动画相关方法

### setAnimatorDuration

设置 flyto、adaptiveSizeByKey、zoomTo 等方法的动画持续时间，这个值是全局的，会影响所有动画过程

| 参数名称 | 说明         | 类型            | 是否必须 | 示例 |
| -------- | ------------ | --------------- | -------- | ---- |
| duration | 动画持续时间 | 整型数字 Number | 是       | 1000 |

| 返回值说明   | 类型           | 示例 |
| ------------ | -------------- | ---- |
| 执行是否成功 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 设置flyto、adaptiveSizeByKey、zoomTo等方法的动画持续时间，这个值是全局的，会影响所有动画过程
 * @function setAnimatorDuration
 * @param {Number} duration 动画持续时间，单位毫秒 默认800ms
 * @return {Boolean} 执行是否成功
 */
viewer3D.setAnimatorDuration(1000);
```

### zoomToBox

将视图缩放到指定包围盒大小

| 名称   | 说明                     | 类型            | 是否必须 | 示例                                            |
| ------ | ------------------------ | --------------- | -------- | ----------------------------------------------- |
| box    | 包围盒                   | 对象 THREE.Box3 | 是       | {min:{x:10,y:100,z:100},max:{x:20,y:200,z:200}} |
| margin | 包围盒缩放比例           | 数字 number     | 否       | 0.5                                             |
| ratio  | 相机与中心距离的拉伸比例 | 数字 number     | 否       | 0.5                                             |

调用方式：

```javascript
/**
 * 缩放到指定包围包围盒大小
 * @function zoomToBox
 * @param {THREE.Box3} box - 包围盒（世界坐标系）
 * @param {Number} margin - 包围盒缩放比例, 缺省值: 0, 当margin > 0 数据集缩小（包围盒变大），当margin < 0 数据集放大（包围盒变小）
 * @param {Number} ratio - 相机与中心距离的拉伸比例, 缺省值: 1
 */
var box = viewer3D.getBoxByComponentsKey([
        "M123456_123456",
        "M123456_123457"
    ]); //获取包围盒
viewer3D.zoomToBox(box, 1, 1);
```

### zoomIn

放大视图

| 名称   | 说明                       | 类型        | 是否必须 | 示例 |
| ------ | -------------------------- | ----------- | -------- | ---- |
| factor | 缩小因子 正数              | 数字 number | 是       | 0.5  |
| cx     | 缩放点的 x 轴屏幕坐标 正数 | 数字 number | 否       | 100  |
| cy     | 缩放点的 y 轴屏幕坐标 正数 | 数字 number | 否       | 200  |

调用方式：

```javascript
/**
 * 放大视图
 * @function zoomIn
 * @param {Number} factor - 缩小因子 正数
 * @param {Number} cx - 缩放点的x轴屏幕坐标 正数
 * @param {Number} cy - 缩放点的y轴屏幕坐标 正数
 * @return {void}
 */
viewer3D.zoomIn(0.5, 100, 100);
```

### zoomOut

缩小视图

| 名称   | 说明                       | 类型        | 是否必须 | 示例 |
| ------ | -------------------------- | ----------- | -------- | ---- |
| factor | 缩小因子 正数              | 数字 number | 是       | 0.5  |
| cx     | 缩放点的 x 轴屏幕坐标 正数 | 数字 number | 否       | 100  |
| cy     | 缩放点的 y 轴屏幕坐标 正数 | 数字 number | 否       | 200  |

调用方式：

```javascript
/**
 * 缩小视图
 * @function zoomOut
 * @param {Number} factor - 放大因子 正数
 * @param {Number} cx - 缩放点的x轴屏幕坐标 正数
 * @param {Number} cy - 缩放点的y轴屏幕坐标 正数
 * @return {void}
 */
viewer3D.zoomOut(0.5, 100, 100);
```

### flyToStandardView

飞跃到预设的标准视角

| 名称             | 说明                                                                                            | 类型          | 是否必须 | 示例                       |
| ---------------- | ----------------------------------------------------------------------------------------------- | ------------- | -------- | -------------------------- |
| stdView          | 视角                                                                                            | 数字 number   | 是       | Engine.EnumStandardView.Top |
| margin           | 包围盒缩放比例, 默认值: 0, margin > 0 数据集缩小（包围盒变大），margin < 0 数据集放大（包围盒变小） | 数字 number   | 否       | 2                          |
| callbackProcess  | 过程中回调函数                                                                                  | 函数 function | 否       | function(){}               |
| callbackFinished | 完成回调函数                                                                                    | 函数 function | 否       | function(){}               |

调用方式：

```javascript
/**
 * 飞跃到预设的标准视角
 * @function flyToStandardView
 * @param {Number} stdView - 视角 枚举类型 {@link EnumStandardView.Top}
 * @param {Number} margin - 包围盒缩放比例, 默认值: 0, margin > 0 数据集缩小（包围盒变大），margin < 0 数据集放大（包围盒变小）
 * @param {function} callbackProcess - 过程中回调函数
 * @param {function} callbackFinished - 完成回调函数
 * @return {void}
 */
viewer3D.flyToStandardView(
    Engine.EnumStandardView.Top,
    0.5,
    function () {
    },
    function () {
    }
);
```

### setStandardViewWithBox

根据指定视角及包围盒进行飞跃和缩放

| 名称    | 说明                                                                                            | 类型            | 是否必须 | 示例                       |
| ------- | ----------------------------------------------------------------------------------------------- | --------------- | -------- | -------------------------- |
| stdView | 视角                                                                                            | 数字 number     | 是       | Engine.EnumStandardView.Top |
| box     | 包围盒                                                                                          | 对象 THREE.Box3 | 否       | new Engine.THREE.Box3();    |
| margin  | 包围盒缩放比例, 默认值: 0, margin > 0 数据集缩小（包围盒变大），margin < 0 数据集放大（包围盒变小） | 数字 number     | 否       | 2                          |
| ratio   | 相机与中心距离的拉伸比例                                                                        | 数字 number     | 否       | 0.5                        |

调用方式：

```javascript
/**
 * 根据指定视角及包围盒进行飞跃和缩放
 * @function setStandardViewWithBox
 * @param {Number} stdView - 视角 枚举类型 {@link EnumStandardView.Top}
 * @param {THREE.Box3} box - 包围盒
 * @param {Number} margin - 包围盒缩放比例, 默认值: 0.0, margin > 0 数据集缩小（包围盒变大），margin < 0 数据集放大（包围盒变小）
 * @param {Number} ratio - 相机与中心距离的拉伸比例, 默认值: 1.0
 * @return {void}
 */
var box = new Engine.THREE.Box3();
viewer3D.setStandardViewWithBox(Engine.EnumStandardView.Top, box, 1, 1);
```

### adaptiveSize

将视图缩放到选中元素的大小

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 将视图缩放到选中元素的大小
 * @function adaptiveSize
 * @return {void}
 */
viewer3D.adaptiveSize();
```

### adaptiveSizeByKey

将视图缩放到指定元素的大小

| 名称 | 说明     | 类型                       | 是否必须 | 示例                                        |
| ---- | -------- | -------------------------- | -------- | ------------------------------------------- |
| key  | 元素 key | 字符串 string 或数组 Array | 是       | M123456_123456 或 [M123456_123,M123456_456] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 聚焦到指定元素的大小
 * @function adaptiveSizeByKey
 * @param {array/string} key  元素key数组或元素key
 * @return {void}
 */
viewer3D.adaptiveSizeByKey("M123456_123456");
```

**demo 示例**

| 示例名称 | 示例地址                                                                                                               |
| -------- | ---------------------------------------------------------------------------------------------------------------------- |
| 聚焦元素 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/adaptiveSizeByKey`)" href="">去体验</a> |

### getBoxByComponentsKey

通过元素 key 获取指定元素组的世界包围盒

| 参数名称         | 说明                                  | 类型                        | 是否必须 | 示例                                      |
| ---------------- | ------------------------------------- | --------------------------- | -------- | ----------------------------------------- |
| key              | 元素 key                              | 字符串 string 或 数组 Array | 是       | "M123456_123" 或[M123456_123,M123456_456] |
| includeInvisible | 是否包含不可见元素的包围盒，默认 true | boolean                     | 否       | true                                      |

| 返回值说明 | 类型            | 示例                                            |
| ---------- | --------------- | ----------------------------------------------- |
| 包围盒     | 对象 THREE.Box3 | {min:{x:10,y:100,z:100},max:{x:20,y:200,z:200}} |

调用方式：

```javascript
/**
 * 获取指定元素组的世界包围盒
 * @function getBoxByComponentsKey
 * @param key {string/array} 元素key或元素key数组
 * @param {boolean} includeInvisible 是否包含不可见元素的包围盒，默认false
 * @return {THREE.Box3} box - 包围盒（世界坐标系）
 */
var box = viewer3D.getBoxByComponentsKey([
        "M123456_123456",
        "M123456_123457"
    ], false);
```

**demo 示例**

| 示例名称         | 示例地址                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| 聚焦元素(包围盒) | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/zoomToBox`)" href="">去体验</a> |

### flyTo

从相机当前位置飞跃到指定的相机姿态，内部调用

| 参数名称              | 说明                    | 类型          | 是否必须 | 示例                                                           |
| --------------------- | ----------------------- | ------------- | -------- | -------------------------------------------------------------- |
| [cameraInfo]          | 相机姿态对象            | 对象 object   | 是       | {position:{x:1,y:2,z:3},target:{x:1,y:2,z:3},up:{x:0,y:0,z:1}} |
| [cameraInfo.position] | 相机姿态对象- 相机位置  | 对象 object   | 是       | {x:1,y:2,z:3}                                                  |
| [cameraInfo.target]   | 相机姿态对象-相机焦点   | 对象 object   | 是       | {x:1,y:2,z:3}                                                  |
| [cameraInfo.up]       | 相机姿态对象-相机正方向 | 对象 object   | 是       | {x:0,y:0,z:1}                                                  |
| callback              | 回调函数                | 函数 function | 否       | function(){}                                                   |
| duration              | 飞跃持续时间                | 数值 number   | 否       | 100                                                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 从相机当前位置飞跃到指定的相机姿态
 * @function flyTo
 * @param {object}[cameraInfo] 相机姿态对象
 * @param {object}[cameraInfo.position] - 相机位置
 * @param {object}[cameraInfo.target] - 相机焦点
 * @param {object}[cameraInfo.up] - 相机正方向
 * @param {function} callback - 动画完成之后的回调函数
 * @param {number} duration - 飞跃持续时间，单位毫秒。不传则使用getAnimatorDuration中的持续时间，默认800.
 */
viewer3D.flyTo(
    {
        position: {
            x: 1,
            y: 2,
            z: 3,
        },
        target: {
            x: 1,
            y: 2,
            z: 3,
        },
        up: {
            x: 0,
            y: 0,
            z: 1,
        },
    },
    function () {
    }
);
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| 相机视角飞跃 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/flyTo`)" href="">去体验</a> |

### linearFlyTo

从相机当前位置飞跃到指定的相机姿态(线性差值)

| 参数名称              | 说明                    | 类型          | 是否必须 | 示例                                                           |
| --------------------- | ----------------------- | ------------- | -------- | -------------------------------------------------------------- |
| [cameraInfo]          | 相机姿态对象            | 对象 object   | 是       | {position:{x:1,y:2,z:3},target:{x:1,y:2,z:3},up:{x:0,y:0,z:1}} |
| [cameraInfo.position] | 相机姿态对象- 相机位置  | 对象 object   | 是       | {x:1,y:2,z:3}                                                  |
| [cameraInfo.target]   | 相机姿态对象-相机焦点   | 对象 object   | 是       | {x:1,y:2,z:3}                                                  |
| [cameraInfo.up]       | 相机姿态对象-相机正方向 | 对象 object   | 是       | {x:0,y:0,z:1}                                                  |
| callback              | 回调函数                | 函数 function | 否       | function(){}                                                   |
| duration              | 飞跃持续时间                | 数值 number   | 否       | 100                                                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 从相机当前位置飞跃到指定的相机姿态
 * @function linearFlyTo
 * @param {object}[cameraInfo] 相机姿态对象
 * @param {object}[cameraInfo.position] - 相机位置
 * @param {object}[cameraInfo.target] - 相机焦点
 * @param {object}[cameraInfo.up] - 相机正方向
 * @param {function} callback - 动画完成之后的回调函数
 * @param {number} duration - 飞跃持续时间，单位毫秒。不传则使用getAnimatorDuration中的持续时间，默认800.
 */
viewer3D.linearFlyTo(
    {
        position: {
            x: 1,
            y: 2,
            z: 3,
        },
        target: {
            x: 1,
            y: 2,
            z: 3,
        },
        up: {
            x: 0,
            y: 0,
            z: 1,
        },
    },
    function () {
    }
);
```

### slerpFlyTo

从相机当前位置飞跃到指定的相机姿态(球形差值)

| 参数名称              | 说明                    | 类型          | 是否必须 | 示例                                                 |
| --------------------- | ----------------------- |-------------| -------- |----------------------------------------------------|
| [cameraInfo]          | 相机姿态对象            | 对象 object   | 是       | {position:{x:1,y:2,z:3},target:{x:1,y:2,z:3},up:{x:0,y:0,z:1}} |
| [cameraInfo.position] | 相机姿态对象- 相机位置  | 对象 object   | 是       | {x:1,y:2,z:3}                                      |
| [cameraInfo.target]   | 相机姿态对象-相机焦点   | 对象 object   | 是       | {x:1,y:2,z:3}                                      |
| [cameraInfo.up]       | 相机姿态对象-相机正方向 | 对象 object   | 是       | {x:0,y:0,z:1}                                      |
| callback              | 回调函数                | 函数 function | 否       | function(){}                                       |
| duration              | 飞跃持续时间                | 数值 number   | 否       | 100                                                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 从相机当前位置飞跃到指定的相机姿态(球形差值)
 * @function slerpFlyTo
 * @param {object}[cameraInfo] 相机姿态对象
 * @param {object}[cameraInfo.position] - 相机位置
 * @param {object}[cameraInfo.target] - 相机焦点
 * @param {object}[cameraInfo.up] - 相机正方向
 * @param {function} callback - 动画完成之后的回调函数
 * @param {number} duration - 飞跃持续时间，单位毫秒。不传则使用getAnimatorDuration中的持续时间，默认800.
 */
viewer3D.slerpFlyTo(
    {
        position: {
            x: 1,
            y: 2,
            z: 3,
        },
        target: {
            x: 1,
            y: 2,
            z: 3,
        },
        up: {
            x: 0,
            y: 0,
            z: 1,
        },
    },
    function () {
    }
);
```

### enabledCameraRotateOfVerticalPolarAngle

设置是否启用相机垂直方向的旋转极值，默认不开启

| 参数名称 | 说明         | 类型           | 是否必须 | 示例 |
| -------- | ------------ | -------------- | -------- | ---- |
| enabled  | 是否启用控制 | 布尔值 boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置是否启用相机垂直方向的旋转极值
 * @function enabledCameraRotateOfVerticalPolarAngle
 * @param {boolean}enabled 是否开启极值控制
 **/
viewer3D.enabledCameraRotateOfVerticalPolarAngle(true);
```

### lockAxisZ

锁定相机绕轴旋转范围，range 不填则为禁止绕该轴旋转

| 参数名称 | 说明                             | 类型 | 是否必须 | 示例                       |
| -------- | -------------------------------- | ---- | -------- | -------------------------- |
| isLock   | 是否锁定                         | bool | 是       | true                       |
| range    | 相机在竖直方向转动时可变化的范围 | 数组 | 否       | [Math.PI / 6, Math.PI / 3] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 锁定相机绕轴旋转范围，range不填则为禁止绕该轴旋转
 * @param {Boolean} isLock - true 锁定， 否则 解锁
 * @param {Array} range 相机在竖直方向转动时可变化的范围，如[Math.PI / 6, Math.PI / 3]
 */
viewer3D.lockAxisZ(true, [
    Math.PI / 6,
    Math.PI / 3
]);
```

**demo 示例**

| 示例名称             | 示例地址                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| 锁定相机绕轴旋转范围 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/lockAxisZ`)" href="">去体验</a> |

### setMinPolarAngle

设置垂直方向可旋转的最小角度 (默认 0)，该方法受 enabledCameraRotateOfVerticalPolarAngle 方法影响

| 参数名称 | 说明         | 类型                  | 是否必须 | 示例            |
| -------- | ------------ | --------------------- | -------- | --------------- |
| angle    | 角度(弧度制) | 数字 number 值域(0-π) | 是       | 3.13 或 Math.PI |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置垂直方向可旋转的最小角度
 * @function setMinPolarAngle
 * @param {number}angle 最小角度（弧度制）
 **/
viewer3D.setMinPolarAngle(Math.PI / 2);
```

### setMaxPolarAngle

设置垂直方向可旋转的最大角度(默认 π)，该方法受 enabledCameraRotateOfVerticalPolarAngle 方法影响

| 参数名称 | 说明         | 类型                  | 是否必须 | 示例            |
| -------- | ------------ | --------------------- | -------- | --------------- |
| angle    | 角度(弧度制) | 数字 number 值域(0-π) | 是       | 3.13 或 Math.PI |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置垂直方向可旋转的最大角度
 * @function setMaxPolarAngle
 * @param {number}angle 最大角度（弧度制）
 **/
viewer3D.setMaxPolarAngle(Math.PI / 2);
```

### getMinPolarAngle

获取垂直方向可旋转的最小角度

| 参数名称 | 说明 | 类型 | 是否必须 | 示例 |
| -------- | ---- | ---- | -------- | ---- |
| 无       |

| 返回值说明                         | 类型        | 示例 |
| ---------------------------------- | ----------- | ---- |
| 当前垂直方向可旋转的最小值(默认 0) | 数字 number | 1.5  |

调用方式：

```javascript
/**
 * 获取垂直方向可旋转的最小角度
 * @function getMinPolarAngle
 * @return {number}最小角度（弧度制）
 **/
var angle = viewer3D.getMinPolarAngle();
```

### getMaxPolarAngle

获取垂直方向可旋转的最大角度

| 参数名称 | 说明 | 类型 | 是否必须 | 示例 |
| -------- | ---- | ---- | -------- | ---- |
| 无       |

| 返回值说明                         | 类型        | 示例 |
| ---------------------------------- | ----------- | ---- |
| 当前垂直方向可旋转的最大值(默认 π) | 数字 number | 1.5  |

调用方式：

```javascript
/**
 * 获取垂直方向可旋转的最大角度
 * @function getMaxPolarAngle
 * @return {number}最大角度（弧度制）
 **/
var angle = viewer3D.getMaxPolarAngle();
```

### enableRotate

是否允许用户旋转

| 参数名称 | 说明     | 类型           | 是否必须 | 示例 |
| -------- | -------- | -------------- | -------- | ---- |
| enabled  | 是否启用 | 布尔值 boolean | 是       | true |

| 返回值说明       | 类型           | 示例 |
| ---------------- | -------------- | ---- |
| 当前是否允许旋转 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 是否允许用户旋转
 * @function enableRotate
 * @param {Boolean} enable  true为允许，false为不允许
 * @return {Boolean} 当前是否允许旋转
 */
viewer3D.enableRotate(true);
```

**demo 示例**

| 示例名称          | 示例地址                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| 允许/禁止元素旋转 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/lock`)" href="">去体验</a> |

### enablePan

是否允许用户平移

| 参数名称 | 说明     | 类型           | 是否必须 | 示例 |
| -------- | -------- | -------------- | -------- | ---- |
| enabled  | 是否启用 | 布尔值 boolean | 是       | true |

| 返回值说明       | 类型           | 示例 |
| ---------------- | -------------- | ---- |
| 当前是否允许平移 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 是否允许用户平移
 * @function enablePan
 * @param {Boolean} enable  true为允许，false为不允许
 * @return {Boolean} 当前是否允许平移
 */
viewer3D.enablePan(true);
```

**demo 示例**

| 示例名称          | 示例地址                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| 允许/禁止元素平移 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/lock`)" href="">去体验</a> |

### enableZoom

是否允许用户缩放

| 参数名称 | 说明     | 类型           | 是否必须 | 示例 |
| -------- | -------- | -------------- | -------- | ---- |
| enabled  | 是否启用 | 布尔值 boolean | 是       | true |

| 返回值说明       | 类型           | 示例 |
| ---------------- | -------------- | ---- |
| 当前是否允许缩放 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 是否允许用户缩放
 * @function enableZoom
 * @param {Boolean} enable  true为允许，false为不允许
 * @return {Boolean} 当前是否允许缩放
 */
viewer3D.enableZoom(true);
```

**demo 示例**

| 示例名称          | 示例地址                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| 允许/禁止元素缩放 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/lock`)" href="">去体验</a> |

### setPointRotateMode

设置相机的绕点旋转模式

| 参数名称 | 说明     | 类型          | 是否必须 | 示例                         |
| -------- | -------- | ------------- | -------- | ---------------------------- |
| mode     | 旋转模式 | 枚举类型 Enum | 是       | Engine.RotatePivotMode.CENTER |

| 返回值说明       | 类型        | 示例 |
| ---------------- | ----------- | ---- |
| 当前的旋转点设置 | 数值 Number | 0    |

调用方式：

```javascript
/**
 * 设置相机的绕点旋转模式
 * @function setPointRotateMode
 * @param {Enum} mode  旋转模式，枚举类型，参见ENGINE.RotatePivotMode
 * @return {Number} 当前的旋转点设置
 */

viewer3D.setPointRotateMode(Engine.RotatePivotMode.CENTER);
```

### setWalkSpeedRate

设置漫游速度速率

| 参数名称 | 说明         | 类型   | 是否必须 | 示例 |
| -------- | ------------ | ------ | -------- | ---- |
| rate     | 运动速度比例 | Number | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 设置漫游速度速率
 * @function setWalkSpeedRate
 * @param {Number} rate  运动速度比例，0.5表示速度为原始的一半。2表示原始的两倍
 * @return {void}
 */

viewer3D.setWalkSpeedRate(0.5);
```

### getWalkSpeedRate

获取漫游速度速率

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 速度速率   | 数值 Number | 1    |

调用方式：

```javascript
/**
 * 获取漫游速度速率
 * @function getWalkSpeedRate
 * @return {Number} 速度速率
 */

viewer3D.getWalkSpeedRate();
```

### rotateCamera

绕指定中心旋转相机

| 参数名称      | 说明       | 类型                             | 是否必须 | 示例                               |
| ------------- | ---------- | -------------------------------- | -------- | ---------------------------------- |
| rotationDelta | 旋转的值   | 数组 Array 或 THREE.Vector2 对象 | 是       | [100,100]或{x:100,y:100}           |
| pivot         | 旋转的支点 | 数组 Array 或 THREE.Vector3 对象 | 是       | [100,100,100]或{x:100,y:100,z:100} |

调用方式：

```javascript
/**
 *  旋转相机
 * @function rotateCamera
 * @param {THREE.Vector2|Array} rotationDelta - 旋转的值：屏幕坐标中的像素值
 * @param {THREE.Vector3|Array} pivot - 旋转的支点：三维空间向量，默认为场景中心点
 *  @return {void}
 */

viewer3D.rotateCamera([
    10,
    0
], [
    100,
    100,
    100
]);
```

### requestPointerLock

自由漫游进入沉浸模式,只有处在自由漫游模式才有效

| 参数名称 | 说明 | 类型 | 是否必须 | 示例 |
| -------- | ---- | ---- | -------- | ---- |
| 无       |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 *  自由漫游进入沉浸模式
 * @function requestPointerLock
 *  @return {void}
 */
viewer3D.requestPointerLock();
```

### getCamera

获取当前相机相关数据

| 参数名称 | 说明 | 类型 | 是否必须 | 示例 |
| -------- | ---- | ---- | -------- | ---- |
| 无       |

| 返回值说明   | 类型     | 示例                                                                                                                                                                                            |
|---------|--------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| 相机信息字符串 | string | '{"name":"persp","position":{"x":53947,"y":24965,"z":14934},"target":{"x":10903,"y":212,"z":259},"up":{"x":0,"y":0,"z":1},"near":2261,"far":7790,"zoom":1,"version":1,"fov":45,"aspect":1.9}' |

调用方式：

```javascript
    /**
 * 获得世界空间的相机状态，包括：
 *     name：     相机名称
 *     position:  位置
 *     target:    相机对准的目标
 *     up:        相机向上的朝向
 * @function getCamera
 * @return {String} 相机信息字符串
 */
viewer3D.getCamera();
```

## 显示效果相关方法

### enableLogarithmicDepthBuffer

设置是否允许启用对数深度缓冲区

| 参数名称 | 说明     | 类型           | 是否必须 | 示例 |
| -------- | -------- | -------------- | -------- | ---- |
| enabled  | 是否启用 | 布尔值 boolean | 是       | true |

调用方式：

```javascript
/**
 * 设置是否允许启用对数深度缓冲区
 * @function enableLogarithmicDepthBuffer
 * @param{Boolean} enable - 是否启用
 * @return {void}
 */
viewer3D.enableLogarithmicDepthBuffer(true);
```

### setDrawingStyle

设置元素绘制风格

| 参数名称 | 说明         | 类型                           | 是否必须 | 示例                         |
| -------- | ------------ | ------------------------------ | -------- | ---------------------------- |
| style    | 元素绘制风格 | 枚举类型 见 Engine.DrawingStyle | 是       | Engine.DrawingStyle.BOARDLINE |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置元素绘制风格
 * @function setDrawingStyle
 * @param{Enumerator} style - 元素绘制风格 见常量 Engine.DrawingStyle {@link DrawingStyle}
 * @return {void}
 */
viewer3D.setDrawingStyle(Engine.DrawingStyle.BOARDLINE);
```

### setExposure

设置曝光系数

| 参数名称 | 说明                                                           | 类型        | 是否必须 | 示例 |
| -------- | -------------------------------------------------------------- | ----------- | -------- | ---- |
| value    | 曝光值 值域 -1 到 1 。0 保持不变，大于 1 时变亮，小于 1 时变暗 | 数字 number | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置曝光系数
 * @function setExposure
 * @param{Number} value - 曝光值 值域 -1到1 。0保持不变，大于1时变亮，小于1时变暗
 * @return {void}
 */
viewer3D.setExposure(0.5);
```

### getBoardlineColor

获取元素轮廓线颜色

| 参数名称 | 说明     | 类型           | 是否必须                      | 示例    |
| -------- | -------- | -------------- | ----------------------------- | ------- |
| dataSetId | 数据集 key | 字符串 stringy | 否 不传会获取第一个数据集的数据 | M123456 |

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| color 对象 | Engine.Color |

调用方式：

```javascript
/**
 * 获取元素轮廓线颜色
 * @function getBoardlineColor
 * @param{String} dataSetId - 数据集key 不传会获取第一个数据集的数据
 * @return {Color} color对象
 */
viewer3D.getBoardlineColor("M123");
```

### setBoardlineColor

设置元素轮廓线颜色

| 参数名称 | 说明     | 类型           | 是否必须              | 示例                     |
| -------- | -------- | -------------- | --------------------- | ------------------------ |
| color    | 颜色对象 | 对象 Color     | 是                    | new Engine.Color(1,1,1,1) |
| dataSetId | 数据集 key | 字符串 stringy | 否 不传会设置所有数据集 | M123456                  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置元素轮廓线颜色
 * @function setBoardlineColor
 * @param{Color} color - 颜色对象 见 Engine.Color对象 {@link Color}
 * @param{String} dataSetId - 数据集key 不传会设置所有数据集
 * @return {void}
 */
viewer3D.setBoardlineColor(new Engine.Color(1, 1, 1, 1), "M123");
```

### restoreBoardlineColor

重置元素轮廓线颜色

| 参数名称 | 说明     | 类型           | 是否必须          | 示例    |
| -------- | -------- | -------------- | ----------------- | ------- |
| dataSetId | 数据集 key | 字符串 stringy | 否 不传会重置所有 | M123456 |
| 无       |          |                |                   |         |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 重置元素轮廓线颜色
 * @function restoreBoardlineColor
 * @param{String} dataSetId - 数据集key 不传会重置所有
 * @return {void}
 */
viewer3D.restoreBoardlineColor("M123");
```

### getSelectionBoardlineColor

获取选中线效果颜色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| color 对象 | Engine.Color |

调用方式：

```javascript
/**
 * 获取选中线效果颜色
 * @function getSelectionBoardlineColor
 * @return {Color} color对象
 */
viewer3D.getSelectionBoardlineColor();
```

### setSelectionBoardlineColor

设置选中线效果颜色

| 参数名称 | 说明     | 类型       | 是否必须 | 示例                     |
| -------- | -------- | ---------- | -------- | ------------------------ |
| color    | 颜色对象 | 对象 Color | 是       | new Engine.Color(1,1,1,1) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置选中线效果颜色
 * @function setSelectionBoardlineColor
 * @param{Color} color - 颜色对象 见 Engine.Color对象 {@link Color}
 * @return {void}
 */
viewer3D.setSelectionBoardlineColor(new Engine.Color(1, 1, 1, 1));
```

### restoreSelectionBoardlineColor

重置选中线效果颜色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 重置选中线效果颜色
 * @function restoreSelectionBoardlineColor
 * @return {void}
 */
viewer3D.restoreSelectionBoardlineColor();
```

### getSelectionColor

获取选中效果颜色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| color 对象 | Engine.Color |

调用方式：

```javascript
/**
 * 获取选中效果颜色
 * @function getSelectionColor
 * @return {Color} color对象
 */
viewer3D.getSelectionColor();
```

### setSelectionColor

设置构选中效果颜色

| 参数名称 | 说明     | 类型       | 是否必须 | 示例                     |
| -------- | -------- | ---------- | -------- | ------------------------ |
| color    | 颜色对象 | 对象 Color | 是       | new Engine.Color(1,1,1,1) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置构选中效果颜色
 * @function setSelectionColor
 * @param{Color} color - 颜色对象 见 Engine.Color对象 {@link Color}
 * @return {void}
 */
viewer3D.setSelectionColor(new Engine.Color(1, 1, 1, 1));
```

### restoreSelectionColor

重置选中效果颜色

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 重置选中效果颜色
 * @function restoreSelectionColor
 * @return {void}
 */
viewer3D.restoreSelectionColor();
```

### setSkyBox

设置场景背景为天空盒

| 参数名称   | 说明                                                           | 类型          | 是否必须 | 示例                                                                                                                                                                                                                                              |
| ---------- | -------------------------------------------------------------- | ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| src        | 图片路径数组或 base64 格式图片数组，如果不传参数，则清空天空盒 | 数组 Array    | 是       | [<br> "WebContent/img/skybox/left.jpg", <br> "WebContent/img/skybox/right.jpg", <br> "WebContent/img/skybox/back.jpg", <br > "WebContent/img/skybox/front.jpg", <br >"WebContent/img/skybox/up.jpg", <br >"WebContent/img/skybox/down.jpg" <br >] |
| onLoad     | 完成回调函数,无参                                              | 方法 function | 否       | function(){}                                                                                                                                                                                                                                      |
| onProgress | 进度通知回调函数，无参                                         | 方法 function | 否       | function(){}                                                                                                                                                                                                                                      |
| onLoad     | 错误回调函数，参数为错误的 event                               | 方法 function | 否       | function(event){}                                                                                                                                                                                                                                 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置场景背景为天空盒
 * @function setSkyBox
 * @param{ Array} src - 图片路径，例如 [ "WebContent/img/skybox/left.jpg",
 "WebContent/img/skybox/right.jpg",
 "WebContent/img/skybox/back.jpg",
 "WebContent/img/skybox/front.jpg",
 "WebContent/img/skybox/up.jpg",
 "WebContent/img/skybox/down.jpg" ]  请按左、右、后、前、上、下的顺序排列图片，如果不传参数，则清空天空盒
 * @param {function} onLoad 完成回调函数
 * @param {function} onProgress 进度通知回调函数
 * @param {function} onError 错误回调函数
 * @return {void}
 */
viewer3D.setSkyBox([
    "WebContent/img/skybox/left.jpg",
    "WebContent/img/skybox/right.jpg",
    "WebContent/img/skybox/back.jpg",
    "WebContent/img/skybox/front.jpg",
    "WebContent/img/skybox/up.jpg",
    "WebContent/img/skybox/down.jpg",
]);
```

### setFrozenMaterial

设置冻结的材质参数

| 参数名称           | 说明                                | 类型        | 是否必须 | 示例              |
| ------------------ | ----------------------------------- | ----------- | -------- | ----------------- |
| params             | 参数对象,传空对象则会恢复默认的材质 | 对象 Object | 是       | {}                |
| params.color       | 颜色对象                            | Engine.Color | 否       | new Engine.Color() |
| params.opacity     | 不透明度,默认 0.2                   | Number      | 否       | 0.2               |
| params.transparent | 是否透明,默认 true                  | Boolean     | 否       | true              |
| params.side        | 面渲染方式,默认双面                 | Number      | 否       | THREE.DoubleSide  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置冻结的材质参数
 * @setFrozenMaterial
 * @param {Object} params  参数对象
 * @param {Engine.Color} [params.color]  颜色对象
 * @param {Number} [params.opacity]  不透明度，默认 0.2
 * @param {Boolean} [params.transparent]  是否透明，默认 true
 * @param {Number} [params.side]  面渲染方式，默认双面。THREE.DoubleSide 双面渲染，THREE.FrontSide 正面渲染，THREE.BackSide 背面渲染
 * @return {void}
 */
viewer3D.setFrozenMaterial({
    color: new Engine.Color(),
    opacity: 0.5,
    transparent: true,
    side: THREE.DoubleSide,
});
```

### useMapAlpha

使用 Map 中包含的透明

| 参数名称 | 说明     | 类型          | 是否必须 | 示例   |
| -------- | -------- | ------------- | -------- | ------ |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 使用Map中包含的透明
 * @function useMapAlpha
 * @param {string} dataSetId 数据集key
 * @return {void}
 */
viewer3D.useMapAlpha("M123");
```

### enableGlowEffect

是否开启发光效果

| 参数名称  | 说明             | 类型           | 是否必须 | 示例 |
| --------- | ---------------- | -------------- | -------- | ---- |
| isEnabled | 是否开启发光效果 | 布尔值 Boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 是否开启发光效果
 * @function .enableGlowEffect
 * @param {Boolean} isEnabled 是否开启发光效果，true为开启，false为关闭
 * @return {void}
 */
viewer3D.enableGlowEffect(true);
```

### setGlowEffectByKey

设置元素、外部元素的发光效果

| 参数名称                | 说明                                 | 类型          | 是否必须 | 示例                        |
| ----------------------- |------------------------------------| ------------- | -------- | --------------------------- |
| dataSetId                | 数据集 key                             | 字符串 string | 是       | "M123"                      |
| ids                     | 元素 key                             | 数组 Array    | 是       | ["M123456_123,M123456_456"] |
| opt                     | 发光效果参数                             | Object        | 是       | {}                          |
| opt.type                | 发光效果类型,“body”为整体发光，“outline”为轮廓线发光 | String        | 是       | “body”                      |
| opt.color               | 发光效果颜色                             | Engine.Color   | 否       | new Engine.Color()           |
| opt.intensity           | 发光强度                               | Number        | 否       | 0.3                         |
| opt.spread              | 扩散程度                               | Number        | 否       | 3                           |
| opt.threshold           | 产生辉光的临界值                           | Number        | 否       | 1                           |
| opt.blurDirectionFactor | 模糊距离的系数                            | Number        | 否       | 1                           |
| opt.useDiffuse          | 是否使用元素本身的颜色,轮廓线发光类型时，该参数无效         | Boolean       | 否       | true                        |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置元素、外部元素的发光效果，例如：外部元素管理器的key为"ExternalComponent"
 * @function setGlowEffectByKey
 * @param {String} dataSetId 元素、外部所属的数据集key
 * @param {Array} ids 元素、外部元素key列表
 * @param {Object} [opt] 发光效果参数
 * @param {String} opt.type 发光效果类型，“body”为整体发光，“outline”为轮廓线发光
 * @param {Engine.Color} opt.color 发光效果颜色
 * @param {Number} opt.intensity 发光强度，取值范围[0,5]，默认值为0.3
 * @param {Number} opt.spread 扩散程度，取值范围[0,5]，默认值为3
 * @param {Number} opt.threshold 产生辉光的临界值，取值范围为[0, 1]，默认值为0
 * @param {Number} opt.blurDirectionFactor 模糊距离的系数，取值范围为{0, 3]，默认值为1
 * @param {Boolean} opt.useDiffuse 是否使用元素本身的颜色，默认false。轮廓线发光类型时，该参数无效
 * @return {void}
 */
viewer3D.setGlowEffectByKey("M123", ["M123_4566"], {
    type: "body",
    color: new Engine.Color(88, 33, 255, 1),
    intensity: 3,
    spread: 5,
    threshold: 0,
    useDiffuse: false,
});
```

### removeGlowEffectByKey

移除元素、外部元素的发光效果

| 参数名称 | 说明     | 类型          | 是否必须 | 示例                        |
| -------- | -------- | ------------- | -------- | --------------------------- |
| dataSetId | 数据集 key | 字符串 string | 是       | "M123"                      |
| ids      | 元素 key | 数组 Array    | 是       | ["M123456_123,M123456_456"] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 移除元素、外部元素的发光效果
 * @function removeGlowEffectByKey
 * @param {String} dataSetId 元素、外部所属的数据集key
 * @param {Array} ids 元素、外部元素key列表
 * @return {void}
 */
viewer3D.removeGlowEffectByKey("M123", ["M123_4566"]);
```

### enableBakeEffect

是否开启烘焙效果，GlobalData.usePack = true 时有效

| 参数名称  | 说明             | 类型           | 是否必须 | 示例   |
| --------- | ---------------- | -------------- | -------- | ------ |
| dataSetId  | 数据集 key         | 字符串 string  | 是       | "M123" |
| isEnabled | 是否开启发光效果 | 布尔值 Boolean | 是       | true   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 是否开启烘焙效果
 * @function enableBakeEffect
 * @param {string} dataSetId 数据集key
 * @param {Boolean} isEnabled 是否开启发光效果，true为开启，false为关闭
 * @return {void}
 */
viewer3D.enableBakeEffect("M123", true);
```

### setBakeMap

设置烘焙效果的 url（启用烘焙时生效）

| 参数名称 | 说明           | 类型          | 是否必须 | 示例           |
| -------- | -------------- | ------------- | -------- | -------------- |
| dataSetId | 数据集 key       | 字符串 string | 是       | "M123"         |
| url      | 贴图文件路径   | 字符串 string | 是       | "123.hdr"      |
| onLoad   | 设置完成的回调 | 函数 function | 否       | function () {} |
| onError  | 发生错误的回调 | 函数 function | 否       | function () {} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置烘焙效果的url
 * @function setBakeMap
 * @param {string} dataSetId 数据集key
 * @param {string} url 贴图文件路径
 * @param {function} onLoad 设置完成的回调
 * @param {function} onError 发生错误的回调
 * @return {void}
 */
viewer3D.setBakeMap(
    "M123",
    "123.hdr",
    function () {
    },
    function () {
    }
);
```

### setBakeMapIntensity

设置烘焙（光照贴图）效果强度，（启用烘焙时生效）

| 参数名称  | 说明                                 | 类型          | 是否必须 | 示例   |
| --------- | ------------------------------------ | ------------- | -------- | ------ |
| dataSetId  | 数据集 key                             | 字符串 string | 是       | "M123" |
| intensity | 强度 数值越大强度越高，一般范围[0-5] | 数字 number   | 是       | 0.5    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置烘焙（光照贴图）效果强度
 * @function setBakeMapIntensity
 * @param {string} dataSetId 数据集key
 * @param {number} intensity 强度，浮点型，数值越大强度越高，一般范围[0-5]
 * @return {void}
 */
viewer3D.setBakeMapIntensity("M123", 0.5);
```

## 盒式剖切相关

### enableSectionBox

启用盒式剖切

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 启用盒式剖切
 * @function enableSectionBox
 * @return {void}
 */
viewer3D.enableSectionBox();
```

**demo 示例**

| 示例名称             | 示例地址                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 启用盒式剖切进度模拟 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/cuttingProgress`)" href="">去体验</a> |

### disableSectionBox

禁用盒式剖切

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 禁用盒式剖切
 * @function disableSectionBox
 * @return {void}
 */
viewer3D.disableSectionBox();
```

### resetSectionBox

重置盒式剖切到初始状态

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 重置盒式剖切到初始状态
 * @function resetSectionBox
 * @return {void}
 */
viewer3D.resetSectionBox();
```

### showSectionBox

显示盒式剖切的剖切盒

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 显示盒式剖切的剖切盒
 * @function showSectionBox
 * @return {void}
 */
viewer3D.showSectionBox();
```

### hideSectionBox

隐藏盒式剖切的剖切盒

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 隐藏盒式剖切的剖切盒
 * @function hideSectionBox
 * @return {void}
 */
viewer3D.hideSectionBox();
```

### setSectionBox

启用盒式剖切

| 参数名称 | 说明       | 类型            | 是否必须 | 示例                                                                                 |
| -------- | ---------- | --------------- | -------- | ------------------------------------------------------------------------------------ |
| box      | Engine.Box3 | 对象 Engine.Box3 | 是       | new THREE.Box3(new THREE.Vector3(-1000,-2000,300),new THREE.Vector3(1000,2000,2000)) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置盒式剖切的剖切盒大小
 * @function setSectionBox
 * @param {Engine.Box3} box 三维空间包围盒
 * @return {void}
 */
var box = new THREE.Box3(new THREE.Vector3(-1000, -2000, 300), new THREE.Vector3(1000, 2000, 2000));
viewer3D.setSectionBox(box);
```

### setSectionBoxProcessByBox

通过包围盒设置盒式剖切的进度（比例）

| 参数名称 | 说明       | 类型            | 是否必须 | 示例                                                                                 |
| -------- | ---------- | --------------- | -------- | ------------------------------------------------------------------------------------ |
| box      | Engine.Box3 | 对象 Engine.Box3 | 是       | new THREE.Box3(new THREE.Vector3(-1000,-2000,300),new THREE.Vector3(1000,2000,2000)) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
   /**
 * 通过包围盒设置盒式剖切的进度（比例）
 * @function setSectionBoxProcessByBox
 * @param {Engine.Box3} box 三维空间包围盒
 * @return {void}
 */
var box = new THREE.Box3(new THREE.Vector3(-1000, -2000, 300), new THREE.Vector3(1000, 2000, 2000));
viewer3D.setSectionBoxProcessByBox(box);
```

### setSectionBoxByKeys

根据元素设置剖切盒

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| keys   | 元素key或元素key数组   | String/String[]   | 是       | "M1601286135625_234936"   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 根据元素设置剖切盒
 * @param {String | String[]} keys 元素key或元素key数组
 */
viewer3D.setSectionBoxByKeys([
    "M1601286135625_234936",
    "M1601286135625_232775"
]);
```

### getSectionBoxState

获取盒式剖切的状态

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型           | 示例 |
| ---------- | -------------- | ---- |
| 剖切状态   | ClipPlanesInfo |

调用方式：

```javascript
/**
 * 获取盒式剖切的状态
 * @function getSectionBoxState
 * @return {ClipPlanesInfo} 剖切状态
 */
var state = viewer3D.getSectionBoxState();
```

### setSectionBoxState

还原盒式剖切的状态

| 参数名称   | 说明 | 类型                | 是否必须 | 示例 |
| ---------- | ---- | ------------------- | -------- | ---- |
| 剖切的状态 |      | 对象 ClipPlanesInfo | 是       |      |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 还原盒式剖切的状态
 * @function setSectionBoxState
 * @param {ClipPlanesInfo} sectionBoxState 剖切状态
 * @return {void}
 */
var state = viewer3D.getSectionBoxState();
viewer3D.setSectionBoxState(state);
```

## 事件

事件类型见 常量中的 EVENT

**demo 示例**

| 示例名称         | 示例地址                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 监听数据集加载完成 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/onLoadModalFinish`)" href="">去体验</a> |
| 监听元素单击     | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/singleClick`)" href="">去体验</a>       |
| 监听元素双击     | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/doubleClick`)" href="">去体验</a>       |

### registerDataSetEventListener

添加数据集相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                       |
| -------- | ---------- | ------------- | -------- | -------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CLICK_PICK |
| listener | 监听的回调 | 方法 function | 是       | function(){}               |

```javascript
/**
 * 该方法用来添加监听器
 * @function registerDataSetEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 * @return {void}
 */
```

```javascript
viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {
});
```

### unregisterDataSetEventListener

移除数据集相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                       |
| -------- | ---------- | ------------- | -------- | -------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CLICK_PICK |
| listener | 监听的回调 | 方法 function | 是       | function(){}               |

```javascript
/**
 * 该方法用来移除监听器
 * @function unregisterDataSetEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调j
 * @return {void}
 */
```

```javascript
viewer3D.unregisterDataSetEventListener(Engine.EVENTS.ON_CLICK_PICK, function () {
});
```

### registerControlEventListener

添加控制相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                          |
| -------- | ---------- | ------------- | -------- | ----------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CONTROL_ENTER |
| listener | 监听的回调 | 方法 function | 是       | function(){}                  |

```javascript
/**
 * 该方法用来添加监听器
 * @function registerControlEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 * @return {void}
 */
```

```javascript
viewer3D.registerControlEventListener(Engine.EVENTS.ON_CONTROL_ENTER, function () {
});
```

### unregisterControlEventListener

移除控制相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                          |
| -------- | ---------- | ------------- | -------- | ----------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CONTROL_ENTER |
| listener | 监听的回调 | 方法 function | 是       | function(){}                  |

```javascript
/**
 * 该方法用来移除监听器
 * @function unregisterControlEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 * @return {void}
 */
```

```javascript
viewer3D.unregisterControlEventListener(Engine.EVENTS.ON_CONTROL_ENTER, function () {
});
```

### registerCameraEventListener

添加相机相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                          |
| -------- | ---------- | ------------- | -------- | ----------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CAMERA_CHANGE |
| listener | 监听的回调 | 方法 function | 是       | function(){}                  |

```js
/**
 * 该方法用来添加监听器
 * @function registerCameraEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 * @return {void}
 */
```

```javascript
viewer3D.registerCameraEventListener(Engine.EVENTS.ON_CAMERA_CHANGE, function () {
});
```

### unregisterCameraEventListener

移除相机相关事件

| 名称     | 说明       | 类型          | 是否必须 | 示例                          |
| -------- | ---------- | ------------- | -------- | ----------------------------- |
| type     | 监听的类型 | 字符串 string | 是       | Engine.EVENTS.ON_CAMERA_CHANGE |
| listener | 监听的回调 | 方法 function | 是       | function(){}                  |

```javascript
/**
 * 该方法用来移除监听器
 * @function unregisterCameraEventListener
 * @param {(string)} type  监听的类型
 * @param {function} listener  监听的回调
 * @return {void}
 */
```

```javascript
viewer3D.unregisterCameraEventListener(Engine.EVENTS.ON_CAMERA_CHANGE, function () {
});
```

## 轴网

### setAxisNetColor

设置轴网颜色

| 参数名称 | 说明                             | 类型          | 是否必须 | 示例      |
| -------- | -------------------------------- | ------------- | -------- | --------- |
| color    | 要设置的颜色                     | 字符串        | 是       | "#ffffff" |
| opacity  | 颜色的透明度，范围 0.0-1.0       | 数字          | 是       | 0.5       |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123"    |

调用方式：

```javascript
/**
 * 设置轴网的颜色和透明度
 * @param {String} color "#ffffff"
 * @param {Number} opacity 0.0 - 1.0
 */
viewer3D.setAxisNetColor("#ffffff", 0.5);
```

### setAxisNetHeight

设置轴网的高度

| 参数名称 | 说明                             | 类型          | 是否必须 | 示例   |
| -------- | -------------------------------- | ------------- | -------- | ------ |
| height   | 高度                             | 数字          | 是       | 0.5    |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123" |

调用方式：

```javascript
/**
 * 设置轴网的高度
 * @function setAxisNetHeight
 * @param {Number} height 高度
 * @param {string} dataSetId  数据集key
 * @return {void}
 */
viewer3D.setAxisNetHeight(5000);
```

### showAxisNet

显示轴网

| 名称     | 说明                             | 类型          | 是否必须 | 示例   |
| -------- | -------------------------------- | ------------- | -------- | ------ |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 显示轴网
 * 默认是隐藏的
 */
viewer3D.showAxisNet();
```

### hideAxisNet

隐藏轴网

| 名称     | 说明                             | 类型          | 是否必须 | 示例   |
| -------- | -------------------------------- | ------------- | -------- | ------ |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 隐藏轴网
 * 默认就是隐藏的
 */
viewer3D.hideAxisNet();
```

### enableAxisNetStayInFront

使轴网保持在最前，始终可见

| 名称     | 说明                             | 类型          | 是否必须 | 示例   |
| -------- | -------------------------------- | ------------- | -------- | ------ |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 让轴网保持在最前，始终可见
 */
viewer3D.enableAxisNetStayInFront();
```

### disableAxisNetStayInFront

取消轴网保持最前，正常显示

| 名称     | 说明                             | 类型          | 是否必须 | 示例   |
| -------- | -------------------------------- | ------------- | -------- | ------ |
| dataSetId | 数据集 key, 无参数时对所有数据集生效 | 字符串 string | 否       | "M123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消轴网保持最前，正常显示
 */
viewer3D.disableAxisNetStayInFront();
```

## 高级接口

### getScene

获取场景，这个场景被添加到根场景中，外部添加的 Object3D 对象都应该放在这里。

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型          | 示例 |
| ---------- | ------------- | ---- |
| 外部场景   | ExternalScene |      |

调用方式：

```javascript
/**
 * 获取场景，这个场景被添加到根场景中，外部添加的Object3D对象都应该放在这里。
 * @function getScene
 * @return {ExternalScene} 外部场景 对象说明见ExternalScene部分文档
 */
viewer3D.getScene();
```

### setSceneUnit

设置场景单位

| 名称 | 说明                                     | 类型   | 是否必须 | 示例                        |
| ---- | ---------------------------------------- | ------ | -------- | --------------------------- |
| unit | 单位，枚举类型，见 Engine.EnumLengthUnits | string | 是       | Engine.EnumLengthUnits.Meter |

| 返回值说明 | 类型        | 示例                                      |
|-------| --------- | --------------------------------------- |
| 无场景单位设置成功则返回true，否则返回false | boolean | 无 |

调用方式：

```javascript
/**
 * 设置场景单位，默认和场景中加载的第一个数据集一致
 * @function setSceneUnit
 * @param {string} unit 单位，枚举类型，见ENGINE.EnumLengthUnits
 * @return {boolean} 场景单位设置成功则返回true，否则返回false
 */
viewer3D.setSceneUnit(Engine.EnumLengthUnits.Meter);
```

### getSceneUnit

获取场景单位

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 单位       | string | "mm" |

调用方式：

```javascript
/**
 * 获取场景单位
 * @function getSceneUnit
 * @returns {string} 单位，枚举类型，见ENGINE.EnumLengthUnits,如cm、dm、mm、m
 */
viewer3D.getSceneUnit();
```

### getRootScene

获取根场景，您不应该直接操作根场景，否则无法保证系统稳定。

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型          | 示例 |
| ---------- | ------------- | ---- |
| 外部场景   | ExternalScene |      |

调用方式：

```javascript
/**
 * 获取根场景，您不应该直接操作根场景，否则无法保证系统稳定。
 * @function getRootScene
 * @return {Scene} 根场景
 */
viewer3D.getRootScene();
```

**demo 示例**

| 示例名称           | 示例地址                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| 添加数据集原点坐标系 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/coordinate`)" href="">去体验</a> |

### updateSceneBoundingBox

更新场景包围盒，数据集会遍历每个 node，重新计算包围盒，外部元素管理器会重新计算 node.boundingBox， 有些外部元素如标签、火焰等可以直接修改
position，因此要调用本方法手动更新。

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 更新场景包围盒，数据集会遍历每个node，重新计算包围盒，外部元素管理器会重新计算node.boundingBox
 * 有些外部元素如标签、火焰等可以直接修改position，因此要调用本方法手动更新；
 */
viewer3D.updateSceneBoundingBox();
```

### getExternalComponentManager

获取外部元素管理器，对应的 id、dataSetId 为"ExternalComponent"

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明         | 类型                     | 示例 |
| ------------------ | ------------------------ | ---- |
| 外部元素管理器对象 | ExternalComponentManager |      |

调用方式：

```javascript
/**
 * 获取外部元素管理器
 * @function Viewer3D.prototype.getExternalComponentManager
 * @returns {ExternalComponentManager} 外部元素管理器对象
 */
viewer3D.getExternalComponentManager();
```

### addExternalObject

添加外部元素

| 名称                   | 说明                   | 类型                        | 是否必须 | 示例                          |
| ---------------------- | ---------------------- | --------------------------- | -------- | ----------------------------- |
| name                   | 外部数据集 name          | 字符串 String               | 是       | "water"                       |
| object                 | mesh 或者 mesh 数组    | 对象 Mesh 或 对象数组 Array | 是       | new THREE.Mesh()              |
| holdMaterialWhenPicked | 选中后保持之前的材质   | 布尔值 boolean              | 否       | false                         |
| customSelectMaterial   | 自定义选中后使用的材质 | 材质对象 object             | 是       | new THREE.MeshBasicMaterial() |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 添加外部元素
 * @function Viewer3D.prototype.addExternalObject
 * @param {string} name 外部数据集name，可以自定义name
 * @param {object | array} object mesh或者mesh数组
 * @param {boolean} [holdMaterialWhenPicked=false] 选中后保持之前的材质
 * @param {object} [customSelectMaterial] 自定义选中后使用的材质，和原始材质具有相同结构
 * @return {void}
 */
viewer3D.addExternalObject("name", new THREE.Mesh(), false, new THREE.MeshBasicMaterial());
```

### addExternalObjects

批量添加外部元素,会自动生成 name

| 名称                   | 说明                   | 类型            | 是否必须 | 示例                          |
| ---------------------- | ---------------------- | --------------- | -------- | ----------------------------- |
| objectArray            | mesh 或者 mesh 数组    | 数组 Array      | 是       | [new THREE.Mesh()]            |
| holdMaterialWhenPicked | 选中后保持之前的材质   | 布尔值 boolean  | 否       | false                         |
| customSelectMaterial   | 自定义选中后使用的材质 | 材质对象 object | 是       | new THREE.MeshBasicMaterial() |

| 返回值说明           | 类型  | 示例    |
| -------------------- | ----- | ------- |
| 随机生成的 name 数组 | Array | ["123"] |

调用方式：

```javascript
/**
 * 批量添加外部元素
 * @function addExternalObjects
 * @param {array} [objectArray] 数组元素是mesh或者mesh数组
 * @param {boolean} [holdMaterialWhenPicked=false] 选中后保持之前的材质
 * @param {object} [customSelectMaterial] 自定义选中后使用的材质，和原始材质具有相同结构
 * @return {Array}  随机生成的name数组
 */
let names = viewer3D.addExternalObjects([new THREE.Mesh()], false, new THREE.MeshBasicMaterial());
```

### removeExternalObjectByName

根据 name 删除指定外部数据集

| 名称 | 说明          | 类型          | 是否必须 | 示例    |
| ---- | ------------- | ------------- | -------- | ------- |
| name | 外部数据集 name | 字符串 String | 是       | "water" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 根据name删除指定外部数据集
 * @function removeExternalObjectByName
 * @param {string} name 外部数据集name
 * @return {void}
 */
viewer3D.removeExternalObjectByName("water");
```

### clearExternalObjects

删除所有外部数据集

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   |      |      |          |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 删除所有外部数据集
 * @function clearExternalObjects
 * @return {void}
 */
viewer3D.clearExternalObjects();
```

### getExternalObjectByName

根据 name 获取外部数据集的 mesh 组

| 名称 | 说明          | 类型          | 是否必须 | 示例    |
| ---- | ------------- | ------------- | -------- | ------- |
| name | 外部数据集 name | 字符串 String | 是       | "water" |

| 返回值说明           | 类型            | 示例             |
| -------------------- | --------------- | ---------------- |
| 返回外部数据集 Mesh 组 | Object 或 Array | new THREE.Mesh() |

调用方式：

```javascript
/**
 * 根据name获取外部数据集的mesh组
 * @function getExternalObjectByName
 * @param {string} [name] 外部数据集name，可以自定义name
 * @returns {object} 返回外部数据集Mesh组
 */
let meshs = viewer3D.getExternalObjectByName("water");
```

### getAllExternalObjects

获取所有外部数据集的 mesh 组

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   |      |      | 是       |

| 返回值说明 | 类型  | 示例               |
| ---------- | ----- | ------------------ |
| 返回数据集组 | Array | [new THREE.Mesh()] |

调用方式：

```javascript
/**
 * 获取所有外部数据集的mesh组
 *  @function getAllExternalObjects
 *  @returns {Array} 返回数据集组
 */
let meshs = viewer3D.getAllExternalObjects();
```

### setComponentsMaterialByKey

根据元素 key 修改元素材质

| 名称                 | 说明                        | 类型                                 | 是否必须 | 示例                                   |
| -------------------- | --------------------------- | ------------------------------------ | -------- | -------------------------------------- |
| key                  | 元素 key                    | string &#124;string[]                | 是       | "m123_123"                             |
| materials            | THREEJS 材质数组            | THREE.Material&#124;THREE.Material[] | 是       | [new THREE.Material()]                 |
| isMaterialsSingleton | 材质是否为单例，单例为 true | boolean                              | 是       | true                                   |
| orders               | 元素材质修改映射表          | object                               | 否       | [{"compMatOrder":0,"replMatOrder":0}]} |

| 返回值说明                    | 类型  | 示例            |
| ----------------------------- | ----- | --------------- |
| 返回元素 key 和材质对象的映射 | objec | {"m123_123":{}} |

调用方式：

```javascript
/**
 * 根据指定的元素key，修改元素材质
 * 方法说明：此方法用于扩展元素材质，允许用户通过THREEJS材质对象，替换元素原始材质对象。
 * @setMaterialComponentsByKey
 * @param {array/string} key 元素key数组或元素key
 * @param {THREE.Material/THREE.Material[]}  materials  用户自定义的材质
 * @param {boolean}  isMaterialsSingleton  标记材质是否为单例
 *      true    :材质为单例模式
 *          说明：会用用户提供参数材质对象替换所有指定元素key参数
 *          应用场景：1：只以显示为主替换元素材质，不做材质位置移动等动画效果
 *                  2：只做相同材质相同偏移效果动画，如设置多根水管元素以相同速度相同方向做材质偏移时
 *          注意事项：当用户使用相同材质对象，以单例模式替换材质的时候，无论用户调用几次该方法，所有元素
 *                  使用的都是相同材质对象，都是用户的材质参数对象
 *      false   :材质为多例模式
 *          说明：会为所有元素提供相同材质副本，用户可以在返回的参数对象中拿到这些材质对象
 *          应用场景：1：当需要为不同元素设置不同材质偏移或者动画时使用，如当需要为不同水管设置相同材质，
 *                  但是材质移动的方向和速度不同时，使用该模式
 *          注意事项：1：在该模式下，当用户创建的材质包含纹理的情况下，用户必须保证纹理以加载完成，否则效果不可预期
 *                  2：当用户把元素材质都指向材质数组中同一个材质时，在本元素下，元素所有材质对象为同一个对象
 *                  3：用户以相同材质对象创建材质数组时，替换后，元素材质依旧时多例模式
 * @param [object[]] orders 元素材质修改映射表
 *      object:{
 *          "compMatOrder":number, 需要修改元素材质的序号
 *          "replMatOrder":number  对应材质数组中的序号
 *         }
 *      此参数为可选参数，如果用户未设置该参数，默认会按照元素材质顺序依次替换用户自定义材质数组中的顺序
 * @return {object}
 */
let object = viewer3D.setComponentsMaterialByKey();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| 修改元素材质 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/mappingFlow`)" href="">去体验</a>      |
| 添加平面贴图 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/componentMapping`)" href="">去体验</a> |

### closeMaterialByKey

取消指定 key 元素的材质修改

| 名称 | 说明     | 类型                  | 是否必须 | 示例       |
| ---- | -------- | --------------------- | -------- | ---------- |
| key  | 元素 key | string &#124;string[] | 是       | "m123_123" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 取消指定key元素的材质修改
 * @deprecated
 * @closeMaterialByKey
 * @param {array/string} key  元素key或者元素key数组
 * @return {void}
 */
viewer3D.closeMaterialByKey("m123_123");
```

**demo 示例**

| 示例名称         | 示例地址                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| 取消元素材质修改 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/mappingFlow`)" href="">去体验</a> |

### getMinDistanceByElementId

获取两个元素之间的最小距离

| 名称          | 说明     | 类型   | 是否必须 | 示例       |
| ------------- | -------- | ------ | -------- | ---------- |
| elementId  | 元素 key | string | 是       | "m123_123" |
| elementId2 | 元素 key | string | 是       | "m123_123" |

| 返回值说明                  | 类型          | 示例 |
| --------------------------- | ------------- | ---- |
| Object                      | 结果          |      |
| Object.start 起点三维坐标   | THREE.Vector3 |      |
| Object.end 终点三维坐标     | THREE.Vector3 |      |
| Object.minDistance 最小距离 | Number        |      |

调用方式：

```javascript
/**
 * 获取两个元素之间的最小距离。
 * @function getMinDistanceByElementId
 * @param {String} elementId 元素key
 * @param {String} elementId2 元素key
 * @return {Object} 结果：{
                start: point,
                end: point,
                minDistance: 0
            }，分别为起点三维坐标、终点三维坐标、最小距离
 */
viewer3D.getMinDistanceByElementId("m123_123", "M123_456");
```

### addToRootScene

将对象添加到场景中

| 名称   | 说明                       | 类型     | 是否必须 | 示例 |
| ------ | -------------------------- | -------- | -------- | ---- |
| object | 需要被添加的 Object3D 对象 | Object3D | 是       |      |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 添加对象到场景中
 * @param {Object3D} object
 */

viewer3D.addToRootScene(object);
```

### removeFromRootScene

将对象从场景中移除

| 名称   | 说明                       | 类型     | 是否必须 | 示例 |
| ------ | -------------------------- | -------- | -------- | ---- |
| object | 需要被移除的 Object3D 对象 | Object3D | 是       |      |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 添加对象到场景中
 * @param {Object3D} object
 */

viewer3D.removeFromRootScene(object);
```

### getTimerManager

获取时间管理器

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 时间管理器 | Object | 无   |

调用方式：

```javascript
/**
 * 获取时间管理器
 * @return {Object} TimerManager
 */

viewer3D.getTimerManager();
```

## 控制模式相关接口

### getCurrentControlName

获得当前控制模式的名字

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明   | 类型          | 示例   |
| ------------ | ------------- | ------ |
| Control 名字 | 字符串 String | "pick" |

调用方式：

```javascript
/**
 * 获得当前控制模式的名字
 * @function getCurrentControlName
 * @return {String} Control 名字
 */
var name = viewer3D.getCurrentControlName();
```

### setControlMode

设置控制模式

| 名称 | 说明                      | 类型          | 是否必须 | 示例                                    |
| ---- | ------------------------- | ------------- | -------- | --------------------------------------- |
| name | Control 名字标识 枚举类型 | 字符串 String | 是       | ControlMode.PICK 见常量中的 ControlMode |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置控制模式
 * @function setControlMode
 * @param {String} name - Control 名字标识 枚举类型，见常量中的ControlMode {@link ControlMode}
 * @return {void}
 */
viewer3D.setControlMode(Engine.ControlMode.PICK);
```

### setControlDefault

设置 Control 模式为默认状态（拾取模式 - Pick Control）

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置Control模式为默认状态（拾取模式 - Pick Control）
 * @function setControlDefault
 * @return {void}
 */
viewer3D.setControlDefault();
```

## 楼层分解

### canFloorExplosion

当前数据集是否可以进行楼层分解，只要存在一个可以分解的数据集就返回 true

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明       | 类型 | 示例 |
| ---------------- | ---- | ---- |
| 是否可以楼层分解 | bool | true |

调用方式：

```javascript
/**
 * 是否可以进行楼层分解，只要存在一个可以分解的数据集就返回true
 * @return {*|boolean}
 */
viewer3D.canFloorExplosion();
```

### floorExplosion

楼层分解，如果当前数据集不可分解，返回 false，否则返回 true

| 名称   | 说明     | 类型   | 是否必须 | 示例 |
| ------ | -------- | ------ | -------- | ---- |
| factor | 分解系数 | number | 是       | 2.0  |

| 返回值说明       | 类型 | 示例 |
| ---------------- | ---- | ---- |
| 是否可以楼层分解 | bool | true |

调用方式：

```javascript
/**
 * 楼层分解，如果当前数据集不可分解，返回false，否则返回true
 * @param factor { 系数，最小为1，建议最大为3}
 * @return {boolean}
 */
viewer3D.floorExplosion(2.0);
```

### closeFloorExplosion

退出楼层分解

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 退出楼层分解
 */
viewer3D.closeFloorExplosion();
```

### setZoomSpeed

设置滚轮缩放速度倍率，相对于默认速度，默认为 1，必须是正数

| 名称  | 说明         | 类型   | 是否必须 | 示例 |
| ----- | ------------ | ------ | -------- | ---- |
| speed | 缩放速度倍率 | number | 是       | 2    |

调用方式：

```javascript
/**
 * 设置相对缩放速度
 * @param {number} speed - 缩放的相对速度，必须是正数
 */
viewer3D.setZoomSpeed(2);
```

### getZoomSpeed

获取当前的滚轮缩放速度倍率

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明             | 类型   | 示例 |
| ---------------------- | ------ | ---- |
| 当前的滚轮缩放速度倍率 | number | 2    |

调用方式：

```javascript
/**
 * 获取当前的相对缩放速度
 * @return {number} - 相对缩放速度
 */
viewer3D.getZoomSpeed();
```

### setZoomOutLimitRate

设置数据集缩小的相对限度

只有 Engine.GlobalData.ConstraintZoom 为 true 才有效（此时开启缩放限制）

| 名称 | 说明     | 类型   | 是否必须 | 示例    |
| ---- | -------- | ------ | -------- | ------- |
| rate | 相对比例 | number | 是       | 11.4514 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置数据集缩小的相对限度
 * @desc 只有ENGINE.GlobalData.ConstraintZoom为true才有效
 * @param {number} rate - 相对比例（默认值11.4514）
 */
viewer3D.setZoomOutLimitRate(10);
```

### getZoomOutLimitRate

获取数据集缩小的相对限度

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型   | 示例    |
| ---------- | ------ | ------- |
| 相对比例   | number | 11.4514 |

调用方式：

```javascript
/**
 * 获取当前的数据集缩小相对限度
 * @return {number} - 相对限度
 */
viewer3D.getZoomOutLimitRate();
```

## 光照

### setLightIntensityFactor

设置场景中所有灯光的光照强度的调整系数，默认是 1.0

| 名称   | 说明     | 类型   | 是否必须 | 示例 |
| ------ | -------- | ------ | -------- | ---- |
| factor | 分解系数 | number | 是       | 2.0  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置场景中所有灯光的光照强度的调整系数
 * 默认是1.0
 * @param {Number} factor - 灯光强度系数，同THREE.js里Light.intensity
 * @return {void}
 */
viewer3D.setLightIntensityFactor(2.0);
```

### enableShadow

设置是否开启场景中的阴影效果

| 名称      | 说明     | 类型    | 是否必须 | 示例 |
| --------- | -------- | ------- | -------- | ---- |
| isEnabled | 是否开启 | Boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置是否开启场景中的阴影效果
 * @function enableShadow
 * @param {Boolean} isEnabled - true为开启，false为关闭
 * @return {void}
 */
viewer3D.enableShadow(true);
```

### updateShadowLight

更新启场景中的阴影效果，如果修改了产生阴影的灯光的位置等信息，请手动调用次方法，使更改生效

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 更新启场景中的阴影效果，如果修改了产生阴影的灯光的位置等信息，请手动调用次方法，使更改生效
 * @function updateShadowLight
 * @return {void}
 */
viewer3D.updateShadowLight();
```

### setShadowLightDir

设置产生阴影的灯光的方向，从原点看向此方向

| 名称 | 说明         | 类型                       | 是否必须 | 示例                                         |
| ---- | ------------ | -------------------------- | -------- | -------------------------------------------- |
| dir  | 三维空间向量 | Array 或 Vector3 或 Object | 是       | [0,0,1]或 new THREE.Vector3()或{x:0,y:0,z:1} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |

调用方式：

```javascript
/**
 * 设置产生阴影的灯光的方向，从原点看向此方向
 * @function setShadowLightDir
 * @param {Array||Vector3||Object} dir 三维空间向量
 * @return {void}
 */
viewer3D.setShadowLightDir([
    0,
    0,
    1
]);
```

### getShadowLightDir

获取当前产生阴影的灯光的方向，从原点看向此方向

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明   | 类型          | 示例          |
| ------------ | ------------- | ------------- |
| 三维空间向量 | THREE.Vector3 | {x:0,y:0,z:1} |

调用方式：

```javascript
/**
 * 获取当前产生阴影的灯光的方向，从原点看向此方向
 * @function getShadowLightDir
 * @return {THREE.Vector3} 三维空间向量
 */
let dir = viewer3D.getShadowLightDir();
```

### getLightDirFromAltitudeAndAzimuth

根据太阳高度角和太阳方位角获取光照方向，朝向原点

| 名称     | 说明               | 类型   | 是否必须 | 示例 |
| -------- | ------------------ | ------ | -------- | ---- |
| altitude | 太阳高度角 ,弧度制 | number | 是       | 1    |
| azimuth  | 太阳方位角 ,弧度制 | number | 是       | 2    |

| 返回值说明   | 类型          | 示例          |
| ------------ | ------------- | ------------- |
| 三维空间向量 | THREE.Vector3 | {x:0,y:0,z:1} |

调用方式：

```javascript
/**
 * 根据太阳高度角和太阳方位角获取光照方向
 * @function getLightDirFromAltitudeAndAzimuth
 * @param {Number} altitude 太阳高度角，弧度制，与地平线平齐为0，在头顶为 PI / 2
 * @param {Number} azimuth 太阳方位角，弧度制，南方为0，顺时针方向为正
 * @return {THREE.Vector3} 三维空间向量
 */
let dir = viewer3D.getLightDirFromAltitudeAndAzimuth(0.5, 0.2);
```

### setShadowAttributes

自定义阴影属性

| 名称                     | 说明                                                                                                                                                 | 类型   | 是否必须 | 示例 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------- | ---- |
| attributes               | 自定义元素属性对象                                                                                                                                   | object | 是       | {}   |
| attributes.position      | 自定义元素光源位置对象                                                                                                                               | object | 否       | {}   |
| attributes.position.x    | 自定义光源位置,x 轴坐标                                                                                                                              | float  | 否       | 0    |
| attributes.position.y    | 自定义光源位置,y 轴坐标                                                                                                                              | float  | 否       | 0    |
| attributes.position.z    | 自定义光源位置,z 轴坐标                                                                                                                              | float  | 否       | 0    |
| attributes.target        | 自定义元素光源朝向位置对象                                                                                                                           | object | 否       | {}   |
| attributes.target.x      | 自定义光源朝向位置,x 轴坐标                                                                                                                          | float  | 否       | 0    |
| attributes.target.y      | 自定义光源朝向位置,y 轴坐标                                                                                                                          | float  | 否       | 0    |
| attributes.target.z      | 自定义光源朝向位置,z 轴坐标                                                                                                                          | float  | 否       | 0    |
| attributes.bias          | 阴影贴图偏差，在确定曲面是否在阴影中时，<br>从标准化深度添加或减去多少。默认值为 0.<br>此处非常小的调整（大约 0.0001）可能有助于<br>减少阴影中的伪影 | float  | 是       | 0    |
| attributes.far           | 近剪裁面                                                                                                                                             | float  | 是       | 0    |
| attributes.near          | 远剪裁面                                                                                                                                             | float  | 是       | 0    |
| attributes.mapSizeWidth  | 阴影贴图宽度                                                                                                                                         | float  | 是       | 0    |
| attributes.mapSizeHeight | 阴影贴图高度                                                                                                                                         | float  | 是       | 0    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * 自定义阴影属性
 * @function setShadowAttributes
 * @param {object} attributes -自定义元素属性对象
 * @param {object} attributes.position -自定义光源位置
 * @param {float} attributes.position.x -自定义光源位置,x轴坐标
 * @param {float} attributes.position.y -自定义光源位置,y轴坐标
 * @param {float} attributes.position.z -自定义光源位置,z轴坐标
 * @param {object} attributes.target -自定义光源位置
 * @param {float} attributes.target.x -自定义光源朝向位置,x轴坐标
 * @param {float} attributes.target.y -自定义光源朝向位置,y轴坐标
 * @param {float} attributes.target.z -自定义光源朝向位置,z轴坐标
 * @param {float} attributes.bias -偏移量
 * @param {float} attributes.far -近剪裁面
 * @param {float} attributes.near -远剪裁面
 * @param {float} attributes.mapSizeWidth -阴影贴图宽度
 * @param {float} attributes.mapSizeHeight -阴影贴图高度
 * @return {void}
 */

let attr = {
        position: {
            x: 0,
            y: 0,
            z: 0,
        },
    };
viewer3D.setShadowAttributes(attr);
```

### resetShadowAttributes

重置阴影属性，恢复默认状态

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | 无   |

调用方式：

```javascript
/**
 * @description 重置阴影属性，恢复默认状态
 * @function resetShadowAttributes
 * @return {void}
 * */

viewer3D.resetShadowAttributes();
```


# 标签聚合

位于：Engine.TagContainer

## 属性

### this.originTags

用户添加的自定义标签列表

### this.aggrTags

聚合标签列表

### this.isRender

是否渲染,请在数据集加载完成之后设置该值为true。

### this.aggrDistance

聚合标签的默认聚合距离

## 方法

### addTag

用来添加用户自定义标签

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| html | 用户自定义的div | string | 是    |见调用方法|
| position | 标签的三维坐标 | Vector3| 是   | 见调用方法|

| 返回值说明 | 类型     | 示例                                                                 |
|-------|--------|--------------------------------------------------------------------|
| tag内容 | object | {id: "123",dom: dom,position: {x:0,y:0,z:0},show: false,x: 0,y: 0} |

```js
const t = new TagContainer(viewer3D);

/**
 * 该方法用来增加一个 tag 标签
 * @method addTag
 * @param {String}  html  表示标签的dom内容和外观，可以自定义tag标签的内容和外观
 * @param  {Vector3} position   表示tag 标签的位置
 * @return {object} 返回刚添加的标签信息
 */
t.addTag(`<div style="background: ${randomColor()}">盈嘉${1}</div>`, new Engine.THREE.Vector3(100, 100, 100))

```

### getTagById

通过id获取tag

| 名称  | 说明     | 类型     | 是否必须 | 示例    |
|-----|--------|--------|------|-------|
| id  | tag的id | string | 是    | "123" |

| 返回值说明 | 类型     | 示例     |
|-------|--------| -------- |
| tag内容 | object | {id: "123",dom: dom,position: {x:0,y:0,z:0},show: false,x: 0,y: 0}  |

```js
const t = new TagContainer(viewer3D);

/**
 * 通过id获取tag
 * @method getTagById
 * @param {String}  id  tag的id
 * @return {object} 返回标签信息
 */
let tag = t.getTagById("123")

```

### removeTagById

通过id移除tag

| 名称  | 说明     | 类型     | 是否必须 | 示例    |
|-----|--------|--------|------|-------|
| id  | tag的id | string | 是    | "123" |

| 返回值说明 | 类型     | 示例     |
|-------|--------| -------- |
| 无     |  |   |

```js
const t = new TagContainer(viewer3D);

/**
 * 通过id移除tag
 * @method removeTagById
 * @param {String}  id  tag的id
 * @return {void}
 */
t.removeTagById("123")

```

### update

更新tag容器内所有的tag标签的属性

```js
// 实例化
const t = new TagContainer(viewer3D);

/**
 * 更新tag容器内所有的tag标签的属性
 * @method update
 */
t.update();

```

### clear

清除所有标签

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | 无   | 无   | 无       | 无   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

```js
// 实例化
const t = new TagContainer(viewer3D);

/**
 * 清除所有标签
 * @method clear
 * @return {void}
 */
t.clear();

```

### resetDistance

重设标签聚合的距离阈值，超过这个距离，标签就聚合；

**如果不传值，则默认使用0.05来重置距离阈值**

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| distance | 用户自定义距离阈值 | Number | 否    |见调用方法|

```js
// 实例化
const t = new TagContainer(viewer3D);

/**
 * 重设标签聚合的距离阈值
 * @method resetDistance
 */
t.resetDistance(0.1);
```

### render

渲染方法，更新后需要调用

```js
// 实例化
const t = new TagContainer(viewer3D);

t.render();
```

### addEventListener

聚合标签添加点击事件和hover事件的回调

```js
// 实例化
const t = new TagContainer(viewer3D);

// 添加聚合标签点击事件回调
t.addEventListener(Engine.EVENTS.ON_AGGREGATE_ONCLICK, data => console.log(data, "点击事件"))

// 添加聚合标签hover事件回调
t.addEventListener(Engine.EVENTS.ON_AGGREGATE_HOVER, data => console.log(data, "hover事件"))

```


# 二维带连线标签 DOM MARK

## 属性

### this.marks 所有 mark 的信息，用 mark 的 id 来唯一标识

### this.allOids 所有 mark 的 id 的集合，数组形式

## 方法

### add

添加标签

| 名称                 | 说明                                                                                                                                                                                                          | 类型                                        | 是否必须             | 示例                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------- | ------------------------------ |
| option               | 标签信息                                                                                                                                                                                                      | object                                      | 是                   | 见下表                         |
| option.id            | 标签 id                                                                                                                                                                                                       | string                                      | 否 (默认 随机字符串) | "123"                          |
| option.title         | 标签 title                                                                                                                                                                                                    | string                                      | 否 (默认"标签")      | "标题"                         |
| option.draggable     | 标签 title 是否允许拖拽                                                                                                                                                                                       | Boolean                                     | 否 (默认 true)       | true                           |
| option.bodyDraggable | 标签整体是否允许拖拽                                                                                                                                                                                          | Boolean                                     | 否 (默认 false)      | true                           |
| option.color         | mark 填充的颜色                                                                                                                                                                                               | array                                       | 否 (默认[255,0,0])   | [255,255,255]                  |
| option.colorLine     | mark 线条的颜色                                                                                                                                                                                               | array                                       | 否 (默认[0,0,0])     | [255,255,255]                  |
| option.startPosition | mark 起点所跟随的三维空间的世界坐标                                                                                                                                                                           | array                                       | 否 (默认[0,0,0])     | [1000,1000,1000]               |
| option.endPosition   | mark 图标主体所处的屏幕坐标                                                                                                                                                                                   | array                                       | 否 (默认[0,0])       | [255,255]                      |
| option.domElement    | mark 中要添加的 dom 元素                                                                                                                                                                                      | dom                                         | 否 (默认 null)       | document.createElement("div"); |
| option.componentId   | 该 mark 关联的元素 key                                                                                                                                                                                        | string                                      | 否 (默认"")          | "M123_456";                    |
| option.mode          | mark 的模式,absolute 模式会忽略 offset 参数，并设置为[0,0]，mark 的位置由 endPosition 决定。relative 模式会忽略 endPosition 参数并设置为[0,0]，mark 的位置由 startPosition 对应的屏幕坐标加 offset 参数决定。 | string 枚举类型，可选项：absolute、relative | 否 (默认"absolute")  | "absolute"                     |
| option.offset        | mark 的偏离量                                                                                                                                                                                                 | array                                       | 否 默认[0,0]         | [100,100]                      |
| option.showPoint     | 是否显示连接线的端点                                                                                                                                                                                          | Boolean                                     | 否 (默认 true)       | true                           |
| option.showLine      | 是否显示连接线                                                                                                                                                                                                | Boolean                                     | 否 (默认 true)       | true                           |
| option.showTitle     | 是否显示 title                                                                                                                                                                                                | Boolean                                     | 否 (默认 true)       | true                           |
| option.show          | 是否显示标签                                                                                                                                                                                                  | Boolean                                     | 否 (默认 true)       | true                           |
| callback             | 回调方法                                                                                                                                                                                                      | function                                    | 否                   | 见调用方法                     |

```javascript
/**
 * 该方法用来添加mark
 * @function add
 * @param [options] {Object}  构建mark的参数
 * @param [options.id] {String}  mark图标的id    （默认随机生成）
 * @param [options.title] {String}  mark图标的title   （默认:mark）
 * @param [options.draggable] {Boolean}  mark图标title是否允许拖拽 （默认为true）
 * @param [options.bodyDraggable] {Boolean}  mark图标整体是否允许拖拽 （默认为false）
 * @param [options.color]{array}  mark填充的颜色 默认[255,0,0]
 * @param [options.colorLine]{array}  mark线条的颜色 默认 colorLine:[0,0,0],
 * @param [options.startPosition]{array}  mark起点所跟随的三维空间的世界坐标。 默认[0,0,0]
 * @param [options.endPosition]{array}  mark图标主体所处的屏幕坐标，默认[0,0]
 * @param [options.domElement]{domElement}  mark中要添加的dom元素
 * @param [options.componentId]{string}  该mark关联的元素key
 * @param [options.mode]{string}  mark的模式
 * @param [options.offset]{array}  mark的偏移
 * @param [options.showPoint]{Boolean}  是否显示连接线的端点，默认true
 * @param [options.showLine]{Boolean}  是否显示连接线，默认true
 * @param [options.showTitle]{Boolean}  是否显示title，默认true
 * @param [options.show]{string}  是否显示标签 ，默认true
 * @param callback {function} 完成添加的回调函数 参数为所创建的mark的id
 */

//调用方法：
var domMark = new Engine.DOMMark(viewer3D);
var domElement = document.createElement("div");
domElement.textContent = "墙壁";
var options = {
	id: "123",
	title: "mark",
	color: [99, 99, 99],
	colorLine: [0, 0, 0],
	startPosition: [3000, -1850, 2000],
	endPosition: [800, 200],
	domElement: domElement,
	offset: [0, 0],
};
domMark.add(options, function (a) {
	alert(a);
});
```

### updateMark

该方法用来更新 mark

| 名称                 | 说明                                                                                                                                                                                                          | 类型                                        | 是否必须             | 示例                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------- | ------------------------------ |
| node                 | 标签 id                                                                                                                                                                                                       | string                                      | 是                   | “123”                          |
| options              | 标签信息                                                                                                                                                                                                      | object                                      | 是                   | 见调用方法                     |
| option.id            | 标签 id                                                                                                                                                                                                       | string                                      | 否 (默认 随机字符串) | "123"                          |
| option.title         | 标签 title                                                                                                                                                                                                    | string                                      | 否 (默认"标签")      | "标题"                         |
| option.draggable     | 标签 title 是否允许拖拽                                                                                                                                                                                       | Boolean                                     | 否 (默认 true)       | true                           |
| option.bodyDraggable | 标签整体是否允许拖拽                                                                                                                                                                                          | Boolean                                     | 否 (默认 false)      | true                           |
| option.color         | mark 填充的颜色                                                                                                                                                                                               | array                                       | 否 (默认[255,0,0])   | [255,255,255]                  |
| option.colorLine     | mark 线条的颜色                                                                                                                                                                                               | array                                       | 否 (默认[0,0,0])     | [255,255,255]                  |
| option.startPosition | mark 起点所跟随的三维空间的世界坐标                                                                                                                                                                           | array                                       | 否 (默认[0,0,0])     | [1000,1000,1000]               |
| option.endPosition   | mark 图标主体所处的屏幕坐标                                                                                                                                                                                   | array                                       | 否 (默认[0,0])       | [255,255]                      |
| option.domElement    | mark 中要添加的 dom 元素                                                                                                                                                                                      | dom                                         | 否 (默认 null)       | document.createElement("div"); |
| option.componentId   | 该 mark 关联的元素 key                                                                                                                                                                                        | string                                      | 否 (默认"")          | "M123_456";                    |
| option.mode          | mark 的模式,absolute 模式会忽略 offset 参数，并设置为[0,0]，mark 的位置由 endPosition 决定。relative 模式会忽略 endPosition 参数并设置为[0,0]，mark 的位置由 startPosition 对应的屏幕坐标加 offset 参数决定。 | string 枚举类型，可选项：absolute、relative | 否 (默认"absolute")  | "absolute"                     |
| option.offset        | mark 的偏离量                                                                                                                                                                                                 | array                                       | 否 默认[0,0]         | [100,100]                      |
| option.showPoint     | 是否显示连接线的端点                                                                                                                                                                                          | Boolean                                     | 否 (默认 true)       | true                           |
| option.showLine      | 是否显示连接线                                                                                                                                                                                                | Boolean                                     | 否 (默认 true)       | true                           |
| option.showTitle     | 是否显示 title                                                                                                                                                                                                | Boolean                                     | 否 (默认 true)       | true                           |

```javascript
/**
 * 该方法用来更新mark，参数的默认值和添加mark时的参数一致
 * @function updateMark
 * @param node {String}  mark的id
 * @param [options] {Object}  构建mark的参数
 * @param [options.title] {String}  mark图标的title   （默认:mark）
 * @param [options.draggable] {Boolean}  mark图标是否允许拖拽 （默认为true）
 * @param [options.color]{array}  mark填充的颜色 默认[255,0,0]
 * @param [options.colorLine]{array}  mark线条的颜色 默认 colorLine:[0,0,0],
 * @param [options.startPosition]{array}  mark起点所跟随的三维空间的世界坐标。 默认[0,0,0]
 * @param [options.endPosition]{array}  mark图标主体所处的屏幕坐标，默认[0,0]
 * @param [options.domElement]{domElement}  mark中要添加的dom元素
 * @param [options.componentId]{string}  该mark关联的元素key
 * @param [options.mode]{string}  mark的模式
 * @param [options.offset]{array}  mark的偏移
 * @param [options.showPoint]{Boolean}  是否显示连接线的端点，
 * @param [options.showLine]{Boolean}  是否显示连接线，
 * @param [options.showTitle]{Boolean}  是否显示title，
 * @param callback {function} 完成添加的回调函数 参数为所创建的mark的id
 */

//调用方法：
var domMark = new Engine.DOMMark(viewer3D);
var domElement = document.createElement("div");
domElement.textContent = "墙壁";
var id = "123";
var options = {
	id: "123",
	title: "mark",
	color: [99, 99, 99],
	colorLine: [0, 0, 0],
	startPosition: [3000, -1850, 2000],
	endPosition: [800, 200],
	domElement: domElement,
};
domMark.updateMark(id, options);
```

### updateColor

该方法用来更新 mark 的填充颜色

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |
| color | 标签填充色         | String 或 Array | 是       | [0,0,0]        |

```javascript
/**
 * 该方法用来更新mark的填充颜色
 * @function updateColor
 * @param nodes {String || Array}  mark的id或id数组
 * @param color {String || Array}  颜色 [0,0,0]、'#000000'或'rgb(0,0,0)'
 */
//调用方法：
domMark.updateColor(["123", "1234"], "rgb(0,0,0)");
```

### updateTitle

该方法用来更新 mark 的标题

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |
| title | 标签标题           | String          | 否       | "mark"         |

```javascript
/**
 * 该方法用来更新mark的标题
 * @function updateTitle
 * @param nodes {String || Array}  mark的id或id数组
 * @param nodes {String}  mark的标题，若为空或空字符串，则删除标题
 */
//调用方法：
domMark.updateTitle(["123", "1234"], "瓦片");
```

### updateDomElement

该方法用来更新 mark 的 dom 元素

| 名称       | 说明     | 类型      | 是否必须 | 示例       |
| ---------- | -------- | --------- | -------- | ---------- |
| node       | 标签 id  | String    | 是       | "123"      |
| domElement | dom 原素 | {element} | 否       | 见调用方法 |

```javascript
/**
 * 该方法用来更新mark的dom元素
 * @function updateDomElement
 * @param node {string} mark的id
 * @param domElement dom元素,若不设置则删除原有dom原素
 */
//调用方法：
var domElement = document.createElement("div");
domElement.textContent = "墙壁";
domMark.updateDomElement("123", domElement);
```

### remove

方法用来将 mark 销毁

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark销毁
 * @function remove
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
domMark.remove(["123", "1234"]);
```

### hide

该方法用来将 mark 隐藏

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark隐藏
 * @function hide
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
domMark.hide(["123", "1234"]);
```

### show

该方法用来将隐藏的 mark 显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将隐藏的mark显示
 * @function show
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
domMark.show(["123", "1234"]);
```

### isolation

该方法用来将选中的 mark 隔离显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将选中的mark隔离显示
 * @function isolation
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
domMark.isolation(["123", "1234"]);
```

### enablePoint

该方法用来设置辅助点的可见性

| 名称   | 说明   | 类型           | 是否必须 | 示例 |
| ------ | ------ | -------------- | -------- | ---- |
| enable | 可见性 | 布尔值 boolean | 是       | true |

```javascript
/**
 * 该方法用来设置辅助点的可见性
 * @function enablePoint
 * @param enable {boolean}  可见性
 */
//调用方法：
domMark.enablePoint(true);
```

### enableLine

该方法用来设置辅助线的可见性

| 名称   | 说明   | 类型           | 是否必须 | 示例 |
| ------ | ------ | -------------- | -------- | ---- |
| enable | 可见性 | 布尔值 boolean | 是       | true |

```javascript
/**
 * 该方法用来设置辅助线的可见性
 * @function enableLine
 * @param enable {boolean}  可见性
 */
//调用方法：
domMark.enableLine(true);
```

### enableTitle

该方法用来设置 title 的可见性

| 名称   | 说明    | 类型           | 是否必须 | 示例  |
| ------ | ------- | -------------- | -------- | ----- |
| enable | 可见性  | 布尔值 boolean | 是       | true  |
| id     | 标签 id | String         | 否       | "123" |

```javascript
/**
 * 该方法用来设置title的可见性
 * @function enableTitle
 * @param enable {boolean}  可见性
 * @param id {string}  标签id，如果不传，则操作所有的标签
 */
//调用方法：
domMark.enableTitle(true);
```


# 三维不面向相机标签 PlaneMark

## 属性

### this.marks

所有mark的信息，用mark的id来唯一标识

### this.elements

Mark的容器，{id : THREE.Object3D}

### this.SelectedMark

选中的mark图标 {Object}

### this.allOids

所有mark的id的集合，数组形式

## 方法

### enabled

该方法用来开启鼠标事件监听

```javascript
    /**
 * 该方法用来开启鼠标事件监听
 * @function enabled 默认开启
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.enabled();
```

### disabled

该方法用来关闭鼠标事件监听

 ```javascript
    /**
 * 该方法用来关闭鼠标事件监听
 * @function disabled
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.disabled();
```

### touchEnabled

该方法用来开启触摸事件监听

 ```javascript
    /**
 * 该方法用来开启触摸事件监听
 * @function touchEnabled
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.touchEnabled();

```

### touchDisabled

该方法用来关闭触摸事件监听

 ```javascript
    /**
 * 该方法用来关闭触摸事件监听
 * @function touchDisabled
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.touchDisabled();

```

### add

该方法用来添加mark

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| option | 标签信息 | object | 是    |见调用方法|
| callback | 回调方法 | function| 否   | 见调用方法|

```javascript
    /**
 * 该方法用来添加mark
 * @function add
 * @param [options] {Object}  构建mark的参数
 * @param [options.URL] {String}  mark图标的地址
 * @param [options.id] {String}  mark图标的id    （默认随机生成）
 * @param [options.side] {Number}  mark图标可见面 0-正面，1-反面，2-双面 （默认双面）
 * @param [options.width] {Number}  mark图标宽度 （默认为图片像素宽度）
 * @param [options.height] {Number}  mark图标的高度  （默认为图片像素高度）
 * @param [options.useImageSize] {Boolean}  mark图标是否使用图片宽高
 * @param [options.opacity] {Number}  mark图标的透明度  （默认为 1）
 * @param [options.transparent] {Boolean}  mark图标是否透明 ,为真时opacity才会生效（默认为 false）
 * @param [options.alwaysVisible] {Boolean}  mark图标是否始终可见 （默认为true）
 * @param [options.color]{array}  mark图标的图片的颜色 默认[1,1,1]  （如果不是1,1,1会覆盖图片本身的颜色）
 * @param [options.position]{array}  mark图标的添加位置，默认为[0,0,0]
 * @param [options.emissive]{array}  mark图标的图片自发光的颜色 默认[0,0,0] （如果不是0,0,0会覆盖图片本身的颜色）
 * @param [options.matrix]{array}  mark图标的4*4的转换矩阵，默认不作变换
 * @param callback {function} 完成添加的回调函数 参数为所创建的mark的id
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
var options = {
    id: "123",
    URL: "./img/fire.png",
    side: 2,
    useImageSize: true,
    alwaysVisible: true,
    matrix: [
        1,
        0,
        0,
        100,
        0,
        1,
        0,
        100,
        0,
        0,
        1,
        100,
        0,
        0,
        0,
        1
    ]
};
planeMark.add(options, function (a) {
    alert(a);
});
```

### updateMark

该方法用来更新Mark

| 名称    | 说明        | 类型       | 是否必须 | 示例           |
| ----- |-----------|----------| --- |--------------|
| node| mark的id   | String   | 是   | "123"        |
| option | 标签信息      | object   | 是   | 见调用方法        |
| callback             | 更新之后的回调   | function | 否   | function(){} |

```javascript
    /**
 * 该方法用来更新Mark
 * @function updateMark
 * @param node {String}  mark的id
 * @param [options] {Object}  更新mark的参数
 * @param [options.URL] {String}  mark图标的地址
 * @param [options.side] {Number}  mark图标可见面 0-正面，1-反面，2-双面
 * @param [options.width] {Number}  mark图标宽度
 * @param [options.height] {Number}  mark图标的高度
 * @param [options.useImageSize] {Boolean}  mark图标是否使用图片宽高
 * @param [options.opacity] {Number}  mark图标的透明度
 * @param [options.transparent] {Boolean}  mark图标是否透明 ,为真时opacity才会生效
 * @param [options.alwaysVisible] {Boolean}  mark图标是否始终可见
 * @param [options.color]{array}  mark图标的图片的颜色
 * @param [options.emissive]{array}  mark图标的图片自发光的颜色
 * @param [options.matrix]{array}  mark图标的4*4的转换矩阵
 * @param callback {function}  更新之后的回调
 */

    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
var options = {
    URL: "./img/fire.png",
    side: 2,
    useImageSize: true,
    alwaysVisible: true,
    matrix: [
        1,
        0,
        0,
        100,
        0,
        1,
        0,
        100,
        0,
        0,
        1,
        100,
        0,
        0,
        0,
        1
    ]
};
planeMark.updateMark("123", options,function(){});

```

### remove

方法用来将mark销毁

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| nodes| 标签id或id数组| String或Array| 是    |["123","1234"]|

```javascript
        /**
 * 该方法用来将mark销毁
 * @function remove
 * @param nodes {String || Array}  mark的id或id数组
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.remove([
    "123",
    "1234"
]);


```

### hide

该方法用来将mark隐藏

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| nodes| 标签id或id数组| String或Array| 是    |["123","1234"]|

```javascript
        /**
 * 该方法用来将mark隐藏
 * @function hide
 * @param nodes {String || Array}  mark的id或id数组
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.hide([
    "123",
    "1234"
]);

```

### show

该方法用来将隐藏的mark显示

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| nodes| 标签id或id数组| String或Array| 是    |["123","1234"]|

```javascript
        /**
 * 该方法用来将隐藏的mark显示
 * @function show
 * @param nodes {String || Array}  mark的id或id数组
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.show([
    "123",
    "1234"
]);

```

### isolation

该方法用来将选中的mark隔离显示

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| nodes| 标签id或id数组| String或Array| 是    |["123","1234"]|

```javascript
        /**
 * 该方法用来将选中的mark隔离显示
 * @function isolation
 * @param nodes {String || Array}  mark的id或id数组
 */
    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.isolation([
    "123",
    "1234"
]);   
  ``````

### listentoSelectMarks  

该方法用来将选中的mark对象返回

```javascript
    /**
 * 该方法用来将选中的mark对象返回
 * @function listentoSelectMarks
 * @param callback {Function}  回调函数，参数为：选中的元素的id（以逗号分隔），选中的元素对象
 */

    //调用方法：
var planeMark = new Engine.PlaneMark(viewer3D);
planeMark.listentoSelectMarks(function (a) {
    planeMark.isolation(a);
});  
``` 


# 三维永远面向相机标签 SpriteMark

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 精灵标签 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/spriteMark`)" href="">去体验</a> |

## 属性

### this.marks

所有 mark 的信息，用 mark 的 id 来唯一标识

### this.elements

mark 的容器 {id: THREE.Object3D}

### this.SelectedMark

选中的 mark 图标 {Object}

### this.allOids

所有 mark 的 id 的集合，数组形式

## 方法

### enabled

该方法用来开启鼠标事件监听

```javascript
/**
 * 该方法用来开启鼠标事件监听
 * @function enabled 默认开启
 */
//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
spriteMark.enabled();
```

### disabled

该方法用来关闭鼠标事件监听

```javascript
/**
 * 该方法用来关闭鼠标事件监听
 * @function disabled
 */
//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
spriteMark.disabled();
```

### touchEnabled

该方法用来开启触摸事件监听

```javascript
/**
 * 该方法用来开启触摸事件监听
 * @function touchEnabled
 */
//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
spriteMark.touchEnabled();
```

### touchDisabled

该方法用来关闭触摸事件监听

```javascript
/**
 * 该方法用来关闭触摸事件监听
 * @function touchDisabled
 */
//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
spriteMark.touchDisabled();
```

### add

该方法用来添加 mark

| 名称     | 说明     | 类型     | 是否必须 | 示例       |
| -------- | -------- | -------- | -------- | ---------- |
| option   | 标签信息 | object   | 是       | 见调用方法 |
| callback | 回调方法 | function | 否       | 见调用方法 |

```javascript
/**
 * 该方法用来添加mark
 * @function add
 * @param [options] {Object}  构建mark的参数
 * @param [options.position] {Array}  mark图标的位置
 * @param [options.url] {String}  mark图标的地址
 * @param [options.id] {String}  mark图标的id    （默认随机生成）
 * @param [options.width] {Number}  mark图标宽度 （默认为图片像素宽度）
 * @param [options.height] {Number}  mark图标的高度  （默认为图片像素高度）
 * @param [options.scale] {Number}  mark图标的缩放比例 （默认为1）
 * @param [options.alwaysVisible] {Boolean}  mark图标的是否始终可见 （默认为true）
 * @param [options.transparent] {Boolean}  mark图标的是否使用alpha通道 （默认为false）
 * @param [options.componentId]{string}  该mark关联的元素key
 * @param [options.hoverEffect]{number}  鼠标移动到该mark上的一个动画效果， 1是放大，2是无效果， 默认是 1 
 * @param [options.title]{string}  该mark title名称
 * @param [options.titleDisplay]{string}  该mark title的显示模式 有三种模式 "none" | "hover" | "fixed"
 * @param [options.titleOffset]{array}  该mark title的位置偏差 [0, 0]
 * @param [options.sizeAttenuation]{Boolean}  标签大小是否随相机变化，默认为true，注意：为false时mark的大小会变为屏幕像素大小，请减小mark的尺寸以满足需要。
 * @param callback {function} 完成添加的回调函数 参数为所创建的mark的id
 * title: "yingjia",
 titleDisplay: "hover",
 */
//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
var options = {
	id: "123",
	url: "./img/fire.png",
	scale: 2,
	useImageSize: true,
	alwaysVisible: true,
	position: [500, 500, 500],
};
spriteMark.add(options, function (a) {
	alert(a);
});
```

### updateMark

该方法用来更新 Mark

| 名称     | 说明           | 类型     | 是否必须 | 示例         |
| -------- | -------------- | -------- | -------- | ------------ |
| node     | mark 的 id     | String   | 是       | "123"        |
| option   | 标签信息       | object   | 是       | 见调用方法   |
| callback | 更新之后的回调 | function | 否       | function(){} |

```javascript
/**
 * 该方法用来更新Mark
 * @function updateMark
 * @param [options] {Object}  更新mark的参数
 * @param [options.position] {Array}  mark图标的位置
 * @param [options.url] {String}  mark图标的地址
 * @param [options.width] {Number}  mark图标宽度 （默认为图片像素宽度）
 * @param [options.height] {Number}  mark图标的高度  （默认为图片像素高度）
 * @param [options.scale] {Number}  mark图标的缩放比例 （默认为1）
 * @param [options.alwaysVisible] {Boolean}  mark图标的是否始终可见 （默认为true）
 * @param [options.transparent] {Boolean}  mark图标的是否使用alpha通道 （默认为false）
 * @param [options.componentId]{string}  该mark关联的元素key
 * @param [options.useImageSize]{Boolean}  是否使用图片本身的尺寸 默认true
 * @param callback {function}  更新之后的回调
 */

//调用方法：
var spriteMark = new Engine.SpriteMark(viewer3D);
var options = {
	url: "./img/fire.png",
	scale: 2,
	useImageSize: true,
	alwaysVisible: true,
};
spriteMark.updateMark("123", options, function () {
});
```

### \_setupTitleContainer

该方法用来创建一个 title 容器，这是一个内部方法

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

```javascript
/**
 * 该方法用来创建一个title 容器
 * @method _setupTitleContainer
 * @param
 * @return
 */

//调用方法：
// 这是一个内部方法，一部情况下不需要外部调用
```

### setTitleShow

该方法用来控制一个精灵标签的 title 的显示模式

| 名称 | 说明                      | 类型   | 是否必须 | 示例   |
| ---- | ------------------------- | ------ | -------- | ------ |
| id   | SpriteMark 实例的 id 属性 | String | 是       | 'a123' |
| show | 显示的模式,               | String | 是       | 'none' |

```javascript
/**
 * 该方法用来控制一个精灵标签的title的显示模式
 * @method setTitleShow
 * @param id {string}  SpriteMark实例的id属性
 * @param show {string}  显示的模式，有三种模式: 'none' | 'fixed' | 'hover'
 */

//调用方法：
// none 表示不显示
// fixed表示固定显示
// hover表示悬停显示
var spriteMark = new Engine.SpriteMark(viewer3D);
var options = {
	id: "123",
	url: "./img/fire.png",
	scale: 2,
	useImageSize: true,
	alwaysVisible: true,
};
spriteMark.add(options, function (id) {
	spriteMark.setTitleShow(id, "hover");
});
```

### animation

该方法用来对精灵标签做心脏跳动的动画

| 名称   | 说明            | 类型   | 是否必须 | 示例 |
| ------ | --------------- | ------ | -------- | ---- |
| Sprite | SpriteMark 实例 | String | 是       | null |

```javascript
/**
 * 该方法用来对精灵标签做心脏跳动的动画
 * @method animation
 * @param Sprite {SpriteMark}  SpriteMark实例
 */

//调用方法：
// 这是一个内部方法，一部情况下不需要外部调用
```

### bigger

该方法用来对精灵标签做放大动画

| 名称   | 说明            | 类型   | 是否必须 | 示例 |
| ------ | --------------- | ------ | -------- | ---- |
| Sprite | SpriteMark 实例 | String | 是       | null |

```javascript
/**
 * 该方法用来对精灵标签做放大动画
 * @method bigger
 * @param Sprite {SpriteMark}  SpriteMark实例
 * @returns {void}
 */

//调用方法：
// 这是一个内部方法，一部情况下不需要外部调用
```

### \_updateTitle

该方法用来对精灵标签做放大动画

| 名称  | 说明         | 类型   | 是否必须 | 示例 |
| ----- | ------------ | ------ | -------- | ---- |
| title | title 的对象 | Object | 是       | null |

```javascript
/**
 * 该方法用来更新一个title的显示效果
 * @method _updateTitle
 * @param {Object} title 一个title对象
 * @returns {void}
 */
//调用方法：
// 这是一个内部方法，一部情况下不需要外部调用
```

### \_addTitle

该方法用来为 sprite 添加一个 title

| 名称   | 说明        | 类型   | 是否必须 | 示例 |
| ------ | ----------- | ------ | -------- | ---- |
| sprite | sprite 实例 | Object | 是       | null |

```javascript
/**
 * 该方法用来为sprite添加一个title
 * @method _addTitle
 * @param {Object} sprite sprite实例
 * @returns {void}
 */
//调用方法：
spriteMark._addTitle(sprite);
```

### setHoverType

该方法用来设置在 hover 模式下的运动效果

| 名称 | 说明                                                               | 类型   | 是否必须 | 示例  |
| ---- | ------------------------------------------------------------------ | ------ | -------- | ----- |
| id   | SpriteMark 实例的 id 属性                                          | string | 是       | '123' |
| type | hover 下 title 跟随鼠标还是固定模式，1 是跟随，2 是固定， 默认是 1 | Number | 是       | '123' |

```javascript
/**
 * 该方法用来设置在hover模式下的运动效果
 * @method setHoverType
 * @param {string} id SpriteMark实例的id属性
 * @param {Number} type hover下title跟随鼠标还是固定模式，1是跟随，2是固定， 默认是 1
 * @returns {void}
 */
//调用方法：
spriteMark.setHoverType("123", 1);
```

### registerEvent

该方法用来对精灵标签添加事件处理

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

```javascript
/**
 * 该方法用来对精灵标签添加事件处理
 * @method registerEvent
 */

//调用方法：
// 这是一个内部方法，一部情况下不需要外部调用
```

### remove

方法用来将 mark 销毁

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark销毁
 * @function remove
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
spriteMark.remove(["123", "1234"]);
```

### hide

该方法用来将 mark 隐藏

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark隐藏
 * @function hide
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
spriteMark.hide(["123", "1234"]);
```

### show

该方法用来将隐藏的 mark 显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将隐藏的mark显示
 * @function show
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
spriteMark.show(["123", "1234"]);
```

### isolation

该方法用来将选中的 mark 隔离显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将选中的mark隔离显示
 * @function isolation
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
spriteMark.isolation(["123", "1234"]);
```

### resize

该方法用来调整 mark 的尺寸

| 名称   | 说明               | 类型            | 是否必须 | 示例           |
| ------ | ------------------ | --------------- | -------- | -------------- |
| nodes  | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |
| width  | 宽度拉伸比例       | Number          | 是       | 5              |
| height | 高度拉伸比例       | Number          | 是       | 10             |

```javascript
/**
 * 该方法用来调整mark的尺寸
 * @function resize
 * @param nodes {Array}  markid数组
 * @param widht {Number}  宽度
 * @param height {Number}  高度
 */

//调用方法：
spriteMark.resize(["123", "1234"], 1000, 2000);
```

### listentoSelectMarks

该方法用来将选中的 mark 对象返回

```javascript
/**
 * 该方法用来将选中的mark对象返回
 * @function listentoSelectMarks
 * @param callback {Function}  回调函数，参数为：选中的元素的id（以逗号分隔），选中的元素对象
 */

//调用方法：
spriteMark.listentoSelectMarks(function (a) {
	spriteMark.isolation(a);
});
```


# 三维永远面向相机旗子形状标签 threeMark

## 属性

### this.marks

Mark 信息集合，mark 的 id 为唯一标识 {Object}

### this.elements

mark 的容器 {id: THREE.Object3D}

### this.SelectedMark

选中的 mark 图标 {Object}

### this.allOids

所有 mark 的 id 的集合，数组形式

## 方法

### enabled

该方法用来开启鼠标事件监听

```javascript
/**
 * 该方法用来开启鼠标事件监听
 * @function enabled 默认开启
 */
//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
threeMark.enabled();
```

### disabled

该方法用来关闭鼠标事件监听

```javascript
/**
 * 该方法用来关闭鼠标事件监听
 * @function disabled
 */
//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
threeMark.disabled();
```

### touchEnabled

该方法用来开启触摸事件监听

```javascript
/**
 * 该方法用来开启触摸事件监听
 * @function touchEnabled
 */
//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
threeMark.touchEnabled();
```

### touchDisabled

该方法用来关闭触摸事件监听

```javascript
/**
 * 该方法用来关闭触摸事件监听
 * @function touchDisabled
 */
//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
threeMark.touchDisabled();
```

### add

该方法用来添加 mark

| 名称     | 说明     | 类型     | 是否必须 | 示例       |
| -------- | -------- | -------- | -------- | ---------- |
| option   | 标签信息 | object   | 是       | 见调用方法 |
| callback | 回调方法 | function | 否       | 见调用方法 |

```javascript
/**
 * 该方法用来添加mark
 * @function add
 * @param [options] {Object}  构建mark的参数
 * @param [options.id] {String}  mark图标的id    （默认随机生成）
 * @param [options.name]{String}  mark图标的文字描述 默认mark
 * @param [options.scale]{Number}  mark的大小比例，默认20
 * @param [options.alwaysVisible] {Boolean}  mark图标是否始终可见 （默认为true）
 * @param [options.color]{array}  mark图标的背景颜色 默认[99,99,99]
 * @param [options.wordColor]{array}  mark图标的文字的颜色 默认[0,0,0]
 * @param [options.position]{array}  mark在三维空间的位置 默认[0,0,0]
 * @param callback {function} 完成添加的回调函数 参数为所创建的mark的id
 */
//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
var options = {
	id: "123",
	name: "出租中",
	scale: 2,
	color: "#00FFFF",
	useImageSize: true,
	alwaysVisible: true,
};
threeMark.add(options, function (a) {
	alert(a);
});
```

### add

该方法用来设置 mark 是否可见

| 名称 | 说明            | 类型    | 是否必须 | 示例  |
| ---- | --------------- | ------- | -------- | ----- |
| id   | mark 的 id      | String  | 是       | '123' |
| show | mark 的显示状态 | Boolean | 是       | true  |

```javascript
/**
 * 设置 mark是否可见
 * @function setMarkShow
 * @param {String} id mark的id
 * @param {Boolean} show  mark的显示状态
 * @private
 */

//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
var options = {
	id: "123",
	name: "出租中",
	scale: 2,
	color: "#00FFFF",
	useImageSize: true,
	alwaysVisible: true,
};
threeMark.add(options, function (a) {
	threeMark.setShow(a, false);
});
```

### updateMark

该方法用来更新 Mark

| 名称   | 说明       | 类型   | 是否必须 | 示例       |
| ------ | ---------- | ------ | -------- | ---------- |
| node   | mark 的 id | String | 是       | "123"      |
| option | 标签信息   | object | 是       | 见调用方法 |

```javascript
/**
 * 该方法用来更新Mark
 * @function updateMark
 * @param [options] {Object}  更新mark的参数
 * @param [options.name]{String}  mark图标的文字描述 默认mark
 * @param [options.scale]{Number}  mark的大小比例，默认20
 * @param [options.alwaysVisible] {Boolean}  mark图标是否始终可见 （默认为true）
 * @param [options.color]{array}  mark图标的背景颜色 默认[99,99,99]
 * @param [options.wordColor]{array}  mark图标的文字的颜色 默认[0,0,0]
 * @param [options.position]{array}  mark在三维空间的位置 默认[0,0,0]
 */

//调用方法：
var threeMark = new Engine.ThreeMark(viewer3D);
var options = {
	name: "已售出",
	scale: 1.5,
	color: "#FF00FF",
	useImageSize: true,
	alwaysVisible: true,
};
threeMark.updateMark("123", options);
```

### remove

方法用来将 mark 销毁

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark销毁
 * @function remove
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
threeMark.remove(["123", "1234"]);
```

### hide

该方法用来将 mark 隐藏

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将mark隐藏
 * @function hide
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
threeMark.hide(["123", "1234"]);
```

### show

该方法用来将隐藏的 mark 显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将隐藏的mark显示
 * @function show
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
threeMark.show(["123", "1234"]);
```

### isolation

该方法用来将选中的 mark 隔离显示

| 名称  | 说明               | 类型            | 是否必须 | 示例           |
| ----- | ------------------ | --------------- | -------- | -------------- |
| nodes | 标签 id 或 id 数组 | String 或 Array | 是       | ["123","1234"] |

```javascript
/**
 * 该方法用来将选中的mark隔离显示
 * @function isolation
 * @param nodes {String || Array}  mark的id或id数组
 */
//调用方法：
threeMark.isolation(["123", "1234"]);
```

### listentoSelectMarks

该方法用来将选中的 mark 对象返回

```javascript
/**
 * 该方法用来将选中的mark对象返回
 * @function listentoSelectMarks
 * @param callback {Function}  回调函数，参数为：选中的元素的id（以逗号分隔），选中的元素对象
 */

//调用方法：
threeMark.listentoSelectMarks(function (a) {
	threeMark.isolation(a);
});
```


# ENGINEUI 用户使用文档

<!-- ## 变更说明

### 新增

* 用户可自定义右键菜单
* 用户可开启数据集树节点统计功能
* 元素智能搜索
* 数据集树添加半透明模式
* 数据集树添加显示房间功能
* 数据集天添加导出元素二维码功能

### 修改

* 初始化方式变更
* 全新的UI样式，并与核心viewer3D库隔离，可以单独使用
* snapshot除了load的行为与add重复外，其余的调用方式和行为没有变化
* mark的核心库仍然在viewer3D内部，因此控制方法不变。但是事件监听由新UI负责，因此listener要加在新UI上。
* 初始化参数有一些调整
* 元素常规搜索功能扩展
* 优化地图导出提示

### 移除

* 路径漫游

### 其他说明

* 针对ios safari出现bounce
  effect，如需屏蔽，可以在根据项目实际情况参考 [这个方案](https://www.bram.us/2016/05/02/prevent-overscroll-bounce-in-ios-mobilesafari-pure-css/)
  。
* 如果出现样式错乱问题，先查看样式是不是和antd冲突。 -->

## 初始化UI

UI初始化的参数

| 名称        | 说明     | 类型        | 是否必须 | 示例           |
| ----------- | -------- | ----------- | -------- | -------------- |
| option | 参数对象 | 对象 Object | 是       | 看调用方式举例 |
| option.viewer3D | 实例化之后的ENGINE. Viewer对象 | 对象 Object | 是       | new Engine. Viewer() |
| option. Engine | 整个ENGINE引擎 | 对象 Object | 是       | window. Engine |
| option.funcOption | 工具栏上按钮是否显示的控制 | 对象 Object | 否 , 默认都显示    | 看调用方式举例 |
| option.customMenu | 自定义右键菜单，按照数组顺序，从上到下排列按钮 | 数组对象 Array | 否      | 看调用方式举例 |

自定义右键菜单功能中，数组中对象的参数说明

| 名称        | 说明     | 类型        | 是否必须 | 示例           |
| ----------- | -------- | ----------- | -------- | -------------- |
| object | 参数对象 | 对象 Object | 是       | 看调用方式举例 |
| object.label | 按钮的名称，如果要覆盖默认的行为，这里需要传原始按钮的名称 | 字符串 string | 是       | new Engine. Viewer() |
| object.disable | 按钮是否不可点击 | 布尔值 Boolean 默认 false| 否       | false |
| object.func | 按钮点击时要触发的方法, 如果按钮有子按钮，那么会忽略该参数 | 函数 function | 否 , 默认为null    | function(){} |
| object.aka | 按钮的别名，有别名时优先显示别名。比如要给默认的按钮改名字 | 字符串 string | 否      | "name" |
| object.children | 按钮的子按钮列表，按钮的嵌套不能超过10层 | 数组对象 Array | 否      | 看调用方式举例 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无    |  null    |   null   |

```html
<head>
    <link rel="stylesheet" type="text/css" href="ENGINEUI.min.css">
</head>

<body>
    <!-- 要先引入viewer3D的script，再引入UI的script -->
    <script src="Engine.min.js"></script>
    <script type="text/javascript" src="ENGINEUI.min.js"></script>
    <script>
        const option = {
            host: "http://localhost",
            viewport: "viewport"
        };
        const viewer3D = new Engine.Viewer(option);
        viewer3D.addView("xxx", "xxx");
        // 以下两个个参数都是必填的
        const engineui = new ENGINEUI({
            viewer3D: viewer3D,
            Engine: Engine,
            // 可选，需要显示哪些工具栏。默认都是true
            funcOption: {
                init: false, // 初始化
                fit: false, // 聚焦
                undo: false, // 撤销
                reset: false, //重置
                roam: false, // 漫游
                pickByRect: false, // 框选
                hide: false, // 隐藏
                isolate: false, // 元素隔离
                section: false, // 剖切
                wireFrame: false, // 线框化
                scatter: false, // 数据集分解
                changeCptColor: false, // 元素变色
                setting: false, // 设置
                fullScreen: false, // 全屏
                changeBgColor: false, // 改变背景色
                cptInfo: false, // 元素信息
                infoTree: false, // 结构树
                measure: false, // 测量
                mark: false, // 标签
                snapshot: false, // 快照
                annotation: false, // 批注
                moreMenu： false //更多
            },
            //  自定义菜单功能传参
            customMenu: [{
                    label: '隐藏',
                    disable: true,
                    func: null,
                    aka: "我就试试",
                    children: null,
                },
                {
                    label: '聚焦',
                    disable: false,
                    func: null,
                    aka: null,
                    children: null,
                },
                {
                    label: '属性信息',
                    disable: false,
                    func: null,
                    aka: null,
                    children: null,
                },
                {
                    label: '更多',
                    disable: false,
                    func: null,
                    aka: null,
                    children: [{
                            label: '其他元素半透明',
                            disable: false,
                            func: null,
                            aka: null,
                            children: null,
                        },
                        {
                            label: '相同类型元素',
                            disable: false,
                            func: null,
                            aka: null,
                            children: null,
                        },
                        {
                            label: '所属部件/族',
                            disable: false,
                            func: null,
                            aka: null,
                            children: null,
                        },
                    ]
                },
                {
                    label: '显示所有对象',
                    disable: false,
                    func: null,
                    aka: null,
                    children: null,
                },
                {
                    label: '123123',
                    disable: false,
                    func: function(e) {
                        console.log(e)
                    },
                    aka: null,
                    children: null,
                },
            ]
        })
    </script>
</body>
```

## 数据集树统计功能

| 名称        | 说明     | 类型        | 是否必须 | 示例           |
| ----------- | -------- | ----------- | -------- | -------------- |
| object | 参数对象 | 对象 Object | 是       | 看调用方式举例 |
| object.layer | 显示数据集树节点统计的层数 | 数字 Number | 是       | {layer: 1, order: true} |
| object.order | 层级正序还是逆序 | 布尔值 Boolean 默认 true| 是       | {layer: 1, order: tue} |

#### 配置描述：

1. 正序配置：{layer: 3, order:true},只显示从1层（根节点）到第3层的节点统计
2. 倒序配置：{layer: 1, order: false}，只显示从第1层（每个分支的叶子节点为第1层）到最顶层的节点数量统计**

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

#### 数据集树统计功能实例

```html

<head>
    <link rel="stylesheet" type="text/css" href="ENGINEUI.min.css">
</head>

<body>
<!-- 要先引入viewer3D的script，再引入UI的script -->
<script src="Engine.min.js"></script>
<script type="text/javascript" src="ENGINEUI.min.js"></script>
<script>
    const option = {
        host: "http://localhost",
        viewport: "viewport"
    };
    const viewer3D = new Engine.Viewer(option);
    viewer3D.addView("xxx", "xxx");
    // 以下两个个参数都是必填的
    const engineui = new ENGINEUI({
        viewer3D: viewer3D,
        Engine: Engine,
        // 正序配置：{layer: 3, order:true},只显示从1层（根节点）到第3层的节点统计；倒序配置：{layer: 1, order: false}，只显示从第1层（每个分支的叶子节点为第1层）到最顶层的节点数量统计
        treeNodeStatistic: {
            layer: 2,
            order: false
        },
        // 可选，需要显示哪些工具栏。默认都是true
        funcOption: {
            init: false, // 初始化
            fit: false, // 聚焦
            undo: false, // 撤销
            reset: false, //重置
            roam: false, // 漫游
            pickByRect: false, // 框选
            hide: false, // 隐藏
            isolate: false, // 元素隔离
            section: false, // 剖切
            wireFrame: false, // 线框化
            scatter: false, // 数据集分解
            changeCptColor: false, // 元素变色
            setting: false, // 设置
            fullScreen: false, // 全屏
            changeBgColor: false, // 改变背景色
            cptInfo: false, // 元素信息
            infoTree: false, // 结构树
            measure: false, // 测量
            mark: false, // 标签
            snapshot: false, // 快照
            annotation: false, // 批注
            moreMenu： false //更多
    },

    )
    }
</script>
</body>
```

## 快照

```js
const snapshot = engineui.snapshot;
```

### 控制方法

#### add

作用： 把单个快照对象信息放入到渲染到快照列表

形式参数： 有

| 名称        | 说明     | 类型        | 是否必须 | 示例           |
| ----------- | -------- | ----------- | -------- | -------------- |
| snapshotObj | 快照信息 | 对象 Object | 是       | 看调用方式举例 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
    /**
     * add 根据传参初始加载快照列表
     */

    var snapshotObj = {
        cameraState: cameraState, //{Object} 对象，相机状态，包含position、target、up
        componentState: componentState, //{Array} 对象数组 , 元素信息，
        highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
        highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
        imageURL: imgURL, //{base64} 当前canvas的截图
        width: w, //{int} 图片宽度，当前canvas图片的宽度
        height: h, //{int} 图片高度，当前canvas图片的高度
        num: num, //{int} 当前快照列表的序号
        code: new Date().getTime().toString(),
        name: "快照" + num, //快照名称
        description: "无注释" //快照描述
    };
    snapshot.add(snapshotObj);
```

#### delete

删除指定快照

形式参数： 有

| 名称 | 说明    | 类型          | 是否必须 | 示例       |
| ---- | ------- | ------------- | -------- | ---------- |
| key  | 快照key | 字符串 string | 是       | "35165165" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 删除指定快照
 * @function delete
 * @param {string} key 快照key
 * @return {void}
 */
snapshot.delete("35165165");
```

#### update

该方法用来更新数据集快照

形式参数： 有

| 名称      | 说明    | 类型          | 是否必须 | 示例       |
| --------- | ------- | ------------- | -------- | ---------- |
| key       | 快照key | 字符串 string | 是       | "35165165" |
| parameter | 参数    | 对象 obkect   | 是       | 见下方     |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 该方法用来更新数据集快照
 * @function update
 * @param {string} key 快照key
 * @param {object} [parameter] 更新的参数
 * @param {string} [parameter.cameraState] 相机状态，包含position、target、up
 * @param {string} [parameter.componentState] 元素状态
 * @param {array} [parameter.highlightElementsKeys] 高亮元素数组
 * @param {array} [parameter.highlightDataSetsKeys] 高亮数据集数组
 * @param {string} [parameter.imageURL] base64格式图片
 * @return {void}
 */
var obj = {
    cameraState: cameraState, //{string} 对象，相机状态，包含position、target、up
    componentState: componentState, //{string} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
}
snapshot.update("35165165", obj);
```

#### rename

重命名指定快照

形式参数： 有

| 名称 | 说明     | 类型          | 是否必须 | 示例       |
| ---- | -------- | ------------- | -------- | ---------- |
| key  | 快照key  | 字符串 string | 是       | "35165165" |
| name | 快照名称 | 字符串 string | 是       | "快照1"    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 重命名指定快照
 * @function rename
 * @param {string} key 指定快照key
 * @param {string} name 快照的新名称
 * @return {void}
 */
snapshot.rename("35165165", "快照1");
```

#### annotation

该方法用来给数据集快照添加或替换描述，

形式参数： 有

| 名称        | 说明     | 类型          | 是否必须 | 示例       |
| ----------- | -------- | ------------- | -------- | ---------- |
| key         | 快照key  | 字符串 string | 是       | "35165165" |
| description | 快照注释 | 字符串 string | 是       | "注释1"    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 该方法用来给数据集快照添加或替换描述，
 * @function annotation
 * @param  {string} key  快照的key
 * @param  {string} description  快照的注释
 * @return {void}
 */
snapshot.annotation("35165165", "注释1");
```

​    

#### restoreToSnapshot

还原到指定快照，

形式参数： 有

| 名称 | 说明    | 类型          | 是否必须 | 示例       |
| ---- | ------- | ------------- | -------- | ---------- |
| key  | 快照key | 字符串 string | 是       | "35165165" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 还原到指定快照
 * @function restoreToSnapshot
 * @param {string} key 快照key
 * @return {void}
 */
snapshot.restoreToSnapshot("35165165");
```

​    

#### clear

作用： 清除所有的快照列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   |      |      |          |      |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * clear 清除所有的快照列表
 * @function clear
 * @return {void}
 */
snapshot.clear();
```

#### makeSnapshots

作用： 获取当前快照信息

形式参数： 无

返回数据： 对象类型 {Object}, 数据格式如下

```javascript
var obj = {
    cameraState: cameraState, //{string} 对象，相机状态，包含position、target、up
    componentState: componentState, //{string} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
    width: w, //{int} 图片宽度，当前canvas图片的宽度
    height: h, //{int} 图片高度，当前canvas图片的高度
    num: num, //{int} 当前快照列表的序号
    code: new Date().getTime().toString(),
    name: "快照" + num, //快照名称
    description: "无注释" //快照描述
}
```

调用方式：

```javascript
/**
 * makeSnapshots 获取当前快照信息
 */
tool.makeSnapshots();
```

#### getSnapshotByKey

作用： 获取当前快照列表指定快照信息

形式参数： 有

| 名称 | 说明    | 类型          | 是否必须 | 示例       |
| ---- | ------- | ------------- | -------- | ---------- |
| key  | 快照key | 字符串 string | 是       | "35165165" |

| 返回值说明 | 类型   | 示例   |
| ---------- | ------ | ------ |
| 快照对象   | object | 见下方 |

返回数据： 对象数组 Object, 数据格式如下

```javascript
var obj = {
    cameraState: cameraState, //{string} 对象，相机状态，包含position、target、up
    componentState: componentState, //{string} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
    width: w, //{int} 图片宽度，当前canvas图片的宽度
    height: h, //{int} 图片高度，当前canvas图片的高度
    num: num, //{int} 当前快照列表的序号
    code: new Date().getTime().toString(),
    name: "快照" + num, //快照名称
    description: "无注释" //快照描述
}
```

调用方式：

```javascript
/**
 * 该方法用来返回指定的快照信息
 * @function getSnapshotByKey
 * @param {string} key 快照key
 * @return {object} {cameraState: cameraState,      //{Object} 对象，相机状态，包含position、target、upcomponentState: componentState,   //{Array} 对象数组 , 元素信息，highlightElementsKeys: highlightElementsKeys,   //{Array}数组，高亮的元素key集合highlightDataSetsKeys: highlightDataSetsKeys,   //{Array}数组，高亮的数据集key集合imageURL: imgURL,  //{base64} 当前canvas的截图width: w,    //{int} 图片宽度，当前canvas图片的宽度height: h,   //{int} 图片高度，当前canvas图片的高度num:　num,    //{int} 当前快照列表的序号code: new Date().getTime().toString(),   name: "快照" + num,     //快照名称description: "无注释"   //快照描述}
 */
snapshot.getSnapshotByKey("35165165");
```

#### getAllSnapshot

作用： 获取当前快照列表所有的快照信息

形式参数： 无

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   |      |      |          |      |

| 返回值说明   | 类型     | 示例   |
| ------------ | -------- | ------ |
| 快照对象数组 | [object] | 见下方 |

返回数据： 对象数组 [Object], 数据格式如下

```javascript
[{
    cameraState: cameraState, //{string} 对象，相机状态，包含position、target、up
    componentState: componentState, //{string} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
    width: w, //{int} 图片宽度，当前canvas图片的宽度
    height: h, //{int} 图片高度，当前canvas图片的高度
    num: num, //{int} 当前快照列表的序号
    code: new Date().getTime().toString(),
    name: "快照" + num, //快照名称
    description: "无注释" //快照描述
}]
```

​    
​     

调用方式：

```javascript
/**
 * 该方法用来返回所有快照信息
 * @function getAllSnapshot
 * @return {array} [{cameraState: cameraState,      //{Object} 对象，相机状态，包含position、target、upcomponentState: componentState,   //{Array} 对象数组 , 元素信息，highlightElementsKeys: highlightElementsKeys,   //{Array}数组，高亮的元素key集合highlightDataSetsKeys: highlightDataSetsKeys,   //{Array}数组，高亮的数据集key集合imageURL: imgURL,  //{base64} 当前canvas的截图width: w,    //{int} 图片宽度，当前canvas图片的宽度height: h,   //{int} 图片高度，当前canvas图片的高度num:　num,    //{int} 当前快照列表的序号code: new Date().getTime().toString(),   name: "快照" + num,     //快照名称description: "无注释"   //快照描述}]
 */
snapshot.getAllSnapshot();
```

#### load

作用： 根据传参初始加载快照列表。

形式参数： 有

| 名称         | 说明         | 类型           | 是否必须 | 示例           |
| ------------ | ------------ | -------------- | -------- | -------------- |
| snapshotsArr | 快照信息数组 | Array, 对象数组 | 是       | 看调用方式举例 |

返回数据： 无

调用方式：

```javascript
        /**
         * load 根据传参初始加载快照列表
         * @function load
         * @param {array} snapshotsArr 为快照对象数组
         * @return {void}
         */

        var snapshotsArr = [{
            cameraState: cameraState, //{Object} 对象，相机状态，包含position、target、up
            componentState: componentState, //{Array} 对象数组 , 元素信息，
            highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
            imageURL: imgURL, //{base64} 当前canvas的截图
            width: w, //{int} 图片宽度，当前canvas图片的宽度
            height: h, //{int} 图片高度，当前canvas图片的高度
            num: num, //{int} 当前快照列表的序号
            code: new Date().getTime().toString(),
            name: "快照" + num, //快照名称
            description: "无注释" //快照描述
        }, {
            cameraState: cameraState, //{Object} 对象，相机状态，包含position、target、up
            componentState: componentState, //{Array} 对象数组 , 元素信息，
            highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
            imageURL: imgURL, //{base64} 当前canvas的截图
            width: w, //{int} 图片宽度，当前canvas图片的宽度
            height: h, //{int} 图片高度，当前canvas图片的高度
            num: num, //{int} 当前快照列表的序号
            code: new Date().getTime().toString(),
            name: "快照" + num, //快照名称
            description: "无注释" //快照描述
        }];
        snapshot.load(snapshotsArr);
```

### 事件监听

下列方法默认值都为null, 需要开发者赋值，下面给出了调用这些方法时会传递的参数

#### addListener

作用： 截取用户在UI上触发的add事件

形式参数： 有

| 名称      | 说明     | 类型          | 是否必须 | 示例   |
| --------- | -------- | ------------- | -------- | ------ |
| parameter | 快照信息 | 对象 Object   | 是       | 见下方 |
| callback  | 回调函数 | 方法 function | 是       | 见下方 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称       | 说明                          | 类型           | 是否必须                                         | 示例   |
| ---------- | ----------------------------- | -------------- | ------------------------------------------------ | ------ |
| state      | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是                                               | true   |
| parameter2 | 快照信息                      | 对象 Object    | 否，如果传递了该参数，那么将用这个参数来创建快照 | 见下方 |

内部调用方式：

```javascript
var parameter = {
    cameraState: cameraState, //{Object} 对象，相机状态，包含position、target、up
    componentState: componentState, //{Array} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
    width: w, //{int} 图片宽度，当前canvas图片的宽度
    height: h, //{int} 图片高度，当前canvas图片的高度
    num: num, //{int} 当前快照列表的序号
    code: new Date().getTime().toString(),
    name: "快照" + num, //快照名称
    description: "无注释" //快照描述
};
snapshot.addListener(parameter, function(state, parameter2) {
    if (state) {
        snapshot.add(parameter2 || parameter);
    }
});
```

#### deleteListener

作用： 截取用户在UI上触发的delete事件

形式参数： 有

| 名称     | 说明     | 类型          | 是否必须 | 示例     |
| -------- | -------- | ------------- | -------- | -------- |
| key      | 快照key  | 字符串 string | 是       | "123456" |
| callback | 回调函数 | 方法 function | 是       | 见下方   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称  | 说明                          | 类型           | 是否必须 | 示例 |
| ----- | ----------------------------- | -------------- | -------- | ---- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是       | true |

内部调用方式：

    

```javascript
snapshot.deleteListener(key, function(state) {});
```

#### restoreToSnapshotListener

作用： 截取用户在UI上触发的restoreToSnapshot事件

形式参数： 有

| 名称     | 说明     | 类型          | 是否必须 | 示例     |
| -------- | -------- | ------------- | -------- | -------- |
| key      | 快照key  | 字符串 string | 是       | "123456" |
| callback | 回调函数 | 方法 function | 是       | 见下方   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称  | 说明                          | 类型           | 是否必须 | 示例 |
| ----- | ----------------------------- | -------------- | -------- | ---- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是       | true |

内部调用方式：

    

```javascript
snapshot.restoreToSnapshotListener(key, function(state) {});
```

#### renameListener

作用： 截取用户在UI上触发的rename事件

形式参数： 有

| 名称     | 说明     | 类型          | 是否必须 | 示例     |
| -------- | -------- | ------------- | -------- | -------- |
| key      | 快照key  | 字符串 string | 是       | "123456" |
| name     | 快照name | 字符串 string | 是       | "快照1"  |
| callback | 回调函数 | 方法 function | 是       | 见下方   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称  | 说明                          | 类型           | 是否必须                                           | 示例    |
| ----- | ----------------------------- | -------------- | -------------------------------------------------- | ------- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是                                                 | true    |
| name  | 快照name                      | 字符串 string  | 否，如果传递了该参数，那么将用这个参数来重命名快照 | "快照1" |

内部调用方式：

```javascript
snapshot.renameListener(key, name, function(state, name2) {});
```

#### annotationListener

作用： 截取用户在UI上触发的annotation事件

形式参数： 有

| 名称        | 说明     | 类型          | 是否必须 | 示例     |
| ----------- | -------- | ------------- | -------- | -------- |
| key         | 快照key  | 字符串 string | 是       | "123456" |
| description | 快照注释 | 字符串 string | 是       | "注释1"  |
| callback    | 回调函数 | 方法 function | 是       | 见下方   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称        | 说明                          | 类型           | 是否必须                                                   | 示例    |
| ----------- | ----------------------------- | -------------- | ---------------------------------------------------------- | ------- |
| state       | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是                                                         | true    |
| description | 快照注释                      | 字符串 string  | 否，如果传递了该参数，那么将用这个参数来添加或替换快照注释 | "注释1" |

内部调用方式：

```javascript
snapshot.annotationListener(key, name, function(state, name2) {});
```

#### updateListener

作用： 截取用户在UI上触发的update事件

形式参数： 有

| 名称      | 说明     | 类型          | 是否必须 | 示例     |
| --------- | -------- | ------------- | -------- | -------- |
| key       | 快照key  | 字符串 string | 是       | "123456" |
| parameter | 快照信息 | 对象 Object   | 是       | 见下方   |
| callback  | 回调函数 | 方法 function | 是       | 见下方   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 不需要     |      |      |
回调函数的参数

| 名称      | 说明                          | 类型           | 是否必须                                         | 示例     |
| --------- | ----------------------------- | -------------- | ------------------------------------------------ | -------- |
| state     | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是                                               | true     |
| name      | 快照name                      | 字符串 string  |                                                  | "快照1"  |
| key       | 快照key                       | 字符串 string  | 否，如果传递了该参数，那么将用这个参数来更新快照 | "123456" |
| parameter | 快照信息                      | 对象 Object    | 否，如果传递了该参数，那么将用这个参数来更新快照 | 见下方   |

```javascript
var parameter = {
    cameraState: cameraState, //{Object} 对象，相机状态，包含position、target、up
    componentState: componentState, //{Array} 对象数组 , 元素信息，
    highlightElementsKeys: highlightElementsKeys, //{Array}数组，高亮的元素key集合
    highlightDataSetsKeys: highlightDataSetsKeys, //{Array}数组，高亮的数据集key集合
    imageURL: imgURL, //{base64} 当前canvas的截图
    width: w, //{int} 图片宽度，当前canvas图片的宽度
    height: h, //{int} 图片高度，当前canvas图片的高度
    num: num, //{int} 当前快照列表的序号
    code: new Date().getTime().toString(),
    name: "快照" + num, //快照名称
    description: "无注释" //快照描述
};
```

内部调用方式：

```javascript
snapshot.updateListener(key, parameter, function(state, key2, parameter2) {});
```

## 标签

### 方法

见文档中的标签类

### 事件监听

```javascript
const mark = engineui.mark
```

#### addListener

作用： 截取用户在UI上触发的add事件

形式参数： 有

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 标签类型 | 字符串 string | 是    | dom或 sprite |
| options | 标签信息 | 对象 Object | 是    | 见BIMWINNER. Engine. DOMMark和BIMWINNER. Engine. SpriteMark  |
| callback | 回调函数 | 方法 function | 是    | 见下方 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 不需要 |  |  |
回调函数的参数

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是    | true |
| parameter2 | 标签信息 | 对象 Object | 否，如果传递了该参数，那么将用这个参数来创建标签    | 见BIMWINNER. Engine. DOMMark和BIMWINNER. Engine. SpriteMark |

内部调用方式：

```javascript
mark.addListener(typeoptions, function(state, parameter2) {

});
```

#### deleteListener

作用： 截取用户在UI上触发的delete事件

形式参数： 有

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 标签类型 | 字符串 string | 是    | dom或 sprite |
| key | 标签key | 字符串 string | 是    | "123456" |
| callback | 回调函数 | 方法 function | 是    | 见下方 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 不需要 |  |  |
回调函数的参数

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是    | true |

内部调用方式：

    

```javascript
mark.deleteListener(type, key, function(state) {});
```

#### updateListener

作用： 截取用户在UI上触发的update事件

形式参数： 有

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 标签类型 | 字符串 string | 是    | dom或 sprite |
| key | 标签key | 字符串 string | 是    | "123456" |
| options | 标签信息 | 对象 Object | 是    | 见BIMWINNER. Engine. DOMMark和BIMWINNER. Engine. SpriteMark |
| callback | 回调函数 | 方法 function | 是    | 见下方 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 不需要 |  |  |
回调函数的参数

| 名称    | 说明         | 类型       | 是否必须 | 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 状态, 为true时才会进行后续操作 | 布尔值 boolean | 是    | true |
| name | 标签name | 字符串 string |     | "标签1" |
| key | 标签key | 字符串 string | 否，如果传递了该参数，那么将用这个参数来更新标签    | "123456" |
| options2 | 标签信息 | 对象 Object | 否，如果传递了该参数，那么将用这个参数来更新标签    | 见BIMWINNER. Engine. DOMMark和BIMWINNER. Engine. SpriteMark |

内部调用方式：

```javascript
mark.updateListener(type, key, options, function(state, key2, options2) {});
```

## 批注

注：只有add方法支持旧的批注数据，一旦调用过add之后，旧的格式转化为新的格式，新版本导出的数据都是新格式。

```javascript
const annotionStore = engineui.annotionStore;
```

### 批注对象示例

```javascript
let annotation = {
    data: {}, // svg上的数据，不要随意修改
    id: "string", // 程序内部生成的，作为批注的唯一标识，如果要修改，要确保唯一。
    name: "批注名",
    //snapshot保存相机和场景的一些信息，和之前一样
    snapshot: {
        cameraState: {},
        code: {},
        componentState: {},
        description: "string",
        highlightElementsKeys: ["string"],
        highlightDataSetsKeys: ["string"],
    }
}
```

### getAllAnnotations 获取所有批注（从界面上得到数据，然后按需保存起来）

```javascript
const annotionStore = engineui.annotionStore;
let array = annotionStore.getAllAnnotations();
//array的类型为[{id:uuid,data:批注数据,snapshot:快照数据}]，其中data就是AnnotationEditor.toJson返回的对象,id是为了标识批注
```

### add 添加批注（从别的地方加载数据到界面上），不会触发addListener回调
支持添加旧的数据格式（图片，非svg）

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.add(item);
//item为getAllAnnotations返回的数组元素
```

### delete 删除批注，不会触发deleteListener回调

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.delete(item.id);
//按照id来删除批注，item为getAllAnnotations返回的数组元素
```

### update 更新批注，不会触发updateListener回调

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.update(item);
//item为getAllAnnotations返回的数组元素
```

### rename 更新批注名，不会触发renameListener回调

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.rename(item.id, name);
//item为getAllAnnotations返回的数组元素, name为新的名字字符串
```

### exit 退出编辑批注，不会触发exitListener回调

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.exit();
```

### addListener 设置添加批注的回调函数

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.addListener = function(annotation, callback) {
    // 拦截到添加批注，在这里可以对annotation进行二次修改
    // ...
    // 一定要记得调用callback
    callback(true | false, annotation);
}
// callback有两个参数（state, annotation）
// state表示是否继续添加，true是，false否
// annotation是批注
```

### deleteListener 设置删除批注的回调函数

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.deleteListener = function(annotationID, callback) {
    // 拦截到删除批注，可以决定是否要继续删除
    // ...
    // 一定要记得调用callback
    callback(true | false);
}
// callback有一个参数（state）
// state表示是否继续删除，true是，false否
```

### updateListener 设置更新批注的回调函数

1、用户点击保存的时候会触发；
2、在批注列表点击“更新批注”按钮的时候会触发；

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.updateListener = function(annotation, callback) {
    // 拦截到更新批注，在这里可以对annotation进行二次修改
    // ...
    // 一定要记得调用callback
    callback(true | false, annotation);
}
// callback有两个参数（state）
// state表示是否继续更新，true是，false否
// annotation是批注
```

### renameListener 设置批注名称的回调函数

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.renameListener = function(annotationID, name, callback) {
    // 拦截到设置批注名称，在这里可以对name进行二次修改或者进行合法验证
    // ...
    // 一定要记得调用callback
    callback(true | false, name);
}
// callback有两个参数（state， name）
// state表示是否继续更新批注名，true是，false否
// name是批注名
```

### exitListener 退出当前编辑批注的回调函数

```javascript
const annotionStore = engineui.annotionStore;
annotionStore.exitListener = function(callback) {
    // 拦截到用户退出操作
    // ...
    // 一定要记得调用callback
    callback(true | false);
}
// callback有一个参数（state）
// state表示是否继续退出，true是，false否
```

### drawAnnotationToSvg 显示批注，将批注绘制到指定svg上

```javascript
const annotionStore = engineui.annotionStore;
let array = annotionStore.getAllAnnotations();
// 第一个参数是AnnotationEditor实例方法toJson返回的数据
// svg必须已经添加到dom上
annotionStore.drawAnnotationToSvg(array[0].data, svg);
```

## 显示路网

### 说明

* 显示之前，必须先自行用服务端接口创建路网。三维部分只负责显示

### 用法

```javascript
const engineui = new ENGINEUI(option)
/**
 * 添加路网
 * @param {string} dataSetId - 数据集key
 * @param {number[]} from - 起点坐标（三维）
 * @param {number[]} to - 终点坐标（三维）
 */
engineui.roadnet.add(dataSetId, from, to)
/**
 * 移除路网
 * @param {string} dataSetId - 数据集key
 * @param {number[]} from - 起点坐标（三维）
 * @param {number[]} to - 终点坐标（三维）
 */
engineui.roadnet.remove(dataSetId, from, to)
/**
 * 获取已添加的路网
 * @param {string} [dataSetId] - 数据集key。不填则获取所有数据集的所有已添加路网
 * @param {number[]} [from] - 起点坐标（三维）。不填则获取指定数据集的所有已添加路网
 * @param {number[]} [to] - 终点坐标（三维）。如果传入起点则必须传入终点
 * @return {null|object|[number,number,number][]} - 路网数据
 */
engineui.roadnet.getRoadnet(dataSetId, from, to)
```

## 右键菜单

### 说明

* 用户可以新增右键菜单

### 用法

```javascript
  /**
   * 添加自定义菜单
   * @param {string} name - 菜单名称
   * @param {boolen} isMore - 添加的自定义菜单放到外面的一级菜单还是“更多”里面的二级菜单，默认是外面的一级菜单
   * @param {function} function - 添加的自定义方法，没有参数会给到该函数，需要用户自己传参
   */
  engineui.plugin.addContextMenu({
      name: "自定义菜单名称",
      isMore: true, // 默认为外面
      onClick: () => {} // 自定义方法
  });
```


# 数据集对比结果展示插件（已废弃）

请使用BOS的数据集对比组件 位于：Engine.Plugins.DataSetCompares

## 相关常量

### Engine.Plugins.DISPLAYMODEL

静态常量：显示模式

* DISPLAYMODEL.AGGREGATION 聚合模式：该模式下，新旧数据集叠加在一起，并在同一个Viewer实例中
* DISPLAYMODEL.SEPARATION 分离模式：该模式下，新旧数据集不重叠，分开了一定距离，并在同一个Viewer实例中
* DISPLAYMODEL.MULTIWINDOW 多窗口模式：该模式下，新旧数据集分别属于一个Viewer示例。旧数据集在左侧，新数据集在右侧

### Engine.Plugins.CompareGlobalData
对比相关的全局数据

.addedColor   新增类型的材质

| 名称    | 说明         | 类型       | 默认| 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数值 number 16进制| 0x008000    | 0x008000 |
| opacity | 不透明度 | 数值 number (0-1)| 1 | 0.5 |

.deletedColor   移除类型的材质

| 名称    | 说明         | 类型       | 默认| 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数值 number 16进制| 0xff0000    | 0x008000 |
| opacity | 不透明度 | 数值 number (0-1)| 1 | 0.5 |

.changedColor   变更类型的材质

| 名称    | 说明         | 类型       | 默认| 示例  |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数值 number 16进制| 0xffa500    | 0x008000 |
| opacity | 不透明度 | 数值 number (0-1)| 1 | 0.5 |

### Engine.Plugins.CompareComponentType
静态常量：对比结果差异类型

* .added 新增
* .deleted 移除
* .changed 变更
* .noChanged 未变更
* .oldChanged 旧场景变更
* .newChanged 新场景变更
* .oldNoChanged 旧场景未变更
* .newNoChanged 新场景未变更

### Engine.Plugins.COMPAREEVENTS
静态常量：事件

* ACCOUNT_NO_EXIST 无法获取用户,
* NO_PERMISSION 没有权限,
* ON_NETWORK_ERROR 网络错误,
* ON_LOAD_INVALID_COMPARES 加载了不合法的对比结果
* ON_LOAD_INVALID_CONTRASTDETAILS 加载了不合法的元素对比详情
* ON_LOAD_INVALID_STATE 获取到了不合法的数据集对比状态
* ON_LOAD_ERROR 请求不成功，具体原因查看事件回调参数


## 实例化方式

参数 option

| 名称    | 说明         | 类型       | 是否必须 | 默认| 示例  |
| ----- | ---------- | -------- | ---- |-----| ------------- |
| host | 主机地址 | 字符串 string |是| "https://engine.weigb.com"   | "http://engine.weigb.com" |
| viewport | 视口 | dom元素 |是| 无 | 0.5 |
| toolbar | 是否显示工具栏 | 布尔值 boolean| 否|true | true |
| coloringImmediately | 是否加载之后立即着色 | 布尔值 boolean| 否| false | true |
| showPanel | 是否直接打开对比结果面板 | 布尔值 boolean| 否| false | true |

参数 type
见 Engine.Plugins.DISPLAYMODEL

```javascript
var option = { host: "http://engine-alpha.weigb.com", viewport: "viewport" };
var type=Engine.DISPLAYMODEL.SEPARATION;
var compare=new Engine.DataSetCompares(option,type);
```
完整页面示例
```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, user-scalable=no, minimum-scale=1.0, maximum-scale=1.0">
    <title>数据集对比</title>
    <link href="http://engine.weigb.com/static/latest/Engine.min.css" rel="stylesheet">
</head>
<body>

<div id="viewport" style="width: 100%; height: 100%;">
</div>

<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>

<script>
    var option = {
        host: "http://engine.weigb.com",
        viewport: "viewport"
    };
    var compare=new Engine.Plugins.DataSetCompares(option,Engine.Plugins.DISPLAYMODEL.SEPARATION);
    compare.addView("C1560218905238","enginealpha","");
    compare.autoResize();

</script>
</body>
</html>

```
## 属性
### firstViewer
旧场景的Viewer实例化对象
### secondViewer
新场景的Viewer实例化对象

## 方法
### addView
添加视图

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| dataSetId | 对比结果的key | 字符串 string | 是    | M123456 |
| projectKey | 项目key | 字符串 string | 是    | engine |
| token | 用户令牌 | 字符串 string | 是    | engine |


| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |  |

调用方式：

```javascript
/**
 * 添加数据集对比
 * @function addView
 * @param {String} compareKey - 对比结果的key
 * @param {String} projectKey - 项目key
 * @param {String} token - 令牌
 * @return {void}
 */
 compare.addView("C1560218905238","enginealpha","");
```

### 事件相关方法
继承自 Engine.EventDispatcher

```javascript
var callback=function(event) {
  console.log(event);
}
//添加监听
compare.addEventListener(Engine.Plugins.COMPAREEVENTS.ON_LOAD_ERROR,callback);
//移除监听
compare.removeEventListener(Engine.Plugins.COMPAREEVENTS.ON_LOAD_ERROR,callback);
```

### resize
设置场景大小，修改窗口大小，单位 px

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| width | 窗口宽 | 整型数字 number | 是    | 100 |
| height | 窗口高 | 整型数字 number | 是    | 200 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
         * 修改窗口大小，单位 px
         * @function resize
         * @param {Number} width - 窗口宽
         * @param {Number} height - 窗口高
         */
      compare.resize(100,200); 
```
### autoResize
自动设置场景大小，修改窗口大小，单位 px

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 自动修改窗口大小，单位 px
     * @function autoResize
     * @return {void}
     */
      compare.autoResize(100,200); 
```

### getClientHeight
获取窗口高度，单位 px

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 窗口高度 |  整型数字 number| 100|

调用方式：

```javascript
    /**
     * 获取窗口高度，单位 px
     * @function getClientHeight
     * @return {number} 窗口高度
     */
      compare.getClientHeight(); 
```
### getClientWidth
获取窗口宽度，单位 px

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 窗口高度 |  整型数字 number| 100|

调用方式：

```javascript
    /**
     * 获取窗口宽度，单位 px
     * @function getClientWidth
     * @return {number} 窗口宽度
     */
      compare.getClientWidth(); 
```

### resetScene
复原场景

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 复原参数 | 对象 object | 否    | {} |
| state.visible | 是否复位元素的可见性 | 布尔值 boolean | 否    | true |
| state.selected | 是否清空高亮列表 | 布尔值 boolean | 否    | true |
| state.transparent | 是否清空半透明列表 | 布尔值 boolean | 否    | true |
| state.colorfully | 是否复位元素的颜色、透明度 | 布尔值 boolean | 否    | true |
| state.view | 是否复位视角到初始位置 | 布尔值 boolean | 否    | true |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 复原场景
     * @function resetScene
     * @param {object} [state]  复原的选项(不传参时恢复所有选项)
     * @param {boolean} [state.visible]   是否复位元素的可见性
     * @param {boolean} [state.selected]   是否清空高亮列表
     * @param {boolean} [state.transparent]  是否清空半透明列表
     * @param {boolean} [state.colorfully]   是否复位元素的颜色、透明度
     * @param {boolean} [state.view]   是否复位视角到初始位置
     * @return {void}
     */
      compare.resetScene({view:true}); 
```
### resetOldScene
复原旧场景

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 复原参数 | 对象 object | 否    | {} |
| state.visible | 是否复位元素的可见性 | 布尔值 boolean | 否    | true |
| state.selected | 是否清空高亮列表 | 布尔值 boolean | 否    | true |
| state.transparent | 是否清空半透明列表 | 布尔值 boolean | 否    | true |
| state.colorfully | 是否复位元素的颜色、透明度 | 布尔值 boolean | 否    | true |
| state.view | 是否复位视角到初始位置 | 布尔值 boolean | 否    | true |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 复原场景
     * @function resetOldScene
     * @param {object} [state]  复原的选项(不传参时恢复所有选项)
     * @param {boolean} [state.visible]   是否复位元素的可见性
     * @param {boolean} [state.selected]   是否清空高亮列表
     * @param {boolean} [state.transparent]  是否清空半透明列表
     * @param {boolean} [state.colorfully]   是否复位元素的颜色、透明度
     * @param {boolean} [state.view]   是否复位视角到初始位置
     * @return {void}
     */
      compare.resetOldScene({view:true}); 
```
### resetNewScene
复原新场景

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| state | 复原参数 | 对象 object | 否    | {} |
| state.visible | 是否复位元素的可见性 | 布尔值 boolean | 否    | true |
| state.selected | 是否清空高亮列表 | 布尔值 boolean | 否    | true |
| state.transparent | 是否清空半透明列表 | 布尔值 boolean | 否    | true |
| state.colorfully | 是否复位元素的颜色、透明度 | 布尔值 boolean | 否    | true |
| state.view | 是否复位视角到初始位置 | 布尔值 boolean | 否    | true |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 复原场景
     * @function resetNewScene
     * @param {object} [state]  复原的选项(不传参时恢复所有选项)
     * @param {boolean} [state.visible]   是否复位元素的可见性
     * @param {boolean} [state.selected]   是否清空高亮列表
     * @param {boolean} [state.transparent]  是否清空半透明列表
     * @param {boolean} [state.colorfully]   是否复位元素的颜色、透明度
     * @param {boolean} [state.view]   是否复位视角到初始位置
     * @return {void}
     */
      compare.resetNewScene({view:true}); 
```

## 元素操作相关方法 

### transparentElementsByType
通过差异类型将元素设置为透明

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为透明
     * @transparentElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.transparentElementsByType(Engine.Plugins.CompareComponentType.added);
```
### transparentOtherElementsByType
将指定元素之外的其他元素设置为透明

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定元素之外的其他元素设置为透明
     * @transparentOtherElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.transparentOtherElementsByType(Engine.Plugins.CompareComponentType.added);
```
### closeTransparentElementsByType
将指定的元素的透明度设置为原始状态

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素的透明度设置为原始状态
     * @function  closeTransparentElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.closeTransparentElementsByType(Engine.Plugins.CompareComponentType.added);
```
### clearComponentTransparentList
清理透明元素列表

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |
 调用方式：

```javascript
    /**
         * 清理透明元素列表
         * @function clearComponentTransparentList
         * @return {void}
         */
 compare.clearComponentTransparentList();
   ```
   
### showElementsByType
将指定的元素设置为可见

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为可见
     * @showElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.showElementsByType(Engine.Plugins.CompareComponentType.added);
```
### hideElementsByType
将指定的元素设置为不可见

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
/**
     * 将指定的元素设置为不可见
     * @hideElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.hideElementsByType(Engine.Plugins.CompareComponentType.added);
```
### highlightElementsByType
将指定的元素设置为高亮

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为高亮
     * @highlightElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.highlightElementsByType(Engine.Plugins.CompareComponentType.added);
```
### addHighlightElementsByType
将指定的元素添加为高亮

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素添加为高亮
     * @addHighlightElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.addHighlightElementsByType(Engine.Plugins.CompareComponentType.added);
```
### closeHighlightElementsByType
将指定的元素设置为不高亮

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为不高亮
     * @closeHighlightElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.closeHighlightElementsByType(Engine.Plugins.CompareComponentType.added);
```
### getHighlightElementsKey
获取高亮的元素的key

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 元素的key数组 | 数组 Array | ["M123_123"]|
调用方式：

```javascript
    /**
         * 获取高亮的元素的key
         * @function getHighlightElementsKey
         * @return {Array} 元素的id数组
         */
 compare.getHighlightElementsKey(); 
```
### clearHighlightList
清空高亮列表

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
            * 清空高亮列表
            * @function clearHighlightList
            * @return {void}
            */
 compare.clearHighlightList(); 
```
### colorfulElementsByType
将指定的元素设置为变色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|
| color | 颜色 | 数字 number 值域(0x000000-0xffffff)| 是    | 0x00ff00 |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度)| 否    | 0.50 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为变色
     * @colorfulElementsByType
     * @param {string} type  对比结果的类型
     * @param {number}  color  要设置的颜色，范围 0x000000-0xFFFFFF  16进制
     * @param {number} opacity  要设置的不透明度(默认为1)，范围 0-1  10进制
     * @return {void}
     */
 compare.colorfulElementsByType(Engine.Plugins.CompareComponentType.added,0x00ff00,1);
```
### closeColorfulElementsByType
将指定的元素取消变色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素取消变色
     * @closeColorfulElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.closeColorfulElementsByType(Engine.Plugins.CompareComponentType.added);
```
### clearColorfulList
取消所有元素的变色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 取消所有元素的变色
     * @clearColorfulList
     * @return {void} 
     */
 compare.clearColorfulList();
```
### wireFrameElementsByType
将指定的元素设置为线框

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素设置为线框
     * @wireFrameElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.wireFrameElementsByType(Engine.Plugins.CompareComponentType.added);
```
### closeWireFrameElementsByType
将指定的元素取消线框

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素取消线框
     * @closeWireFrameElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.closeWireFrameElementsByType(Engine.Plugins.CompareComponentType.added);
```
### clearWireframeList
取消所有元素的线框化

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 取消所有元素的线框化
     * @clearWireFrameList
     * @return {void}
     */
 compare.clearWireframeList();
```
### isolateElementsByType
将指定的元素隔离

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|
| state | 元素状态 true为隐藏，false为略微可见，数据集true| 布尔值 boolean | 否    | true |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素隔离
     * @isolateElementsByType
     * @param {string} type  对比结果的类型
     * @param {boolean} state  元素状态，true为隐藏，false为略微可见，数据集true
     * @return {void}
     */
 compare.isolateElementsByType(Engine.Plugins.CompareComponentType.added,true);
```
### closeIsolateElementsByType
将指定的元素从隔离列表中移除，如果移除之后列表为空，那么显示所有元素

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| type | 差异类型 | 字符串 string | 是    | 见  Engine.Plugins.CompareComponentType|

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 将指定的元素从隔离列表中移除，如果移除之后列表为空，那么显示所有元素
     * @closeIsolateElementsByType
     * @param {string} type  对比结果的类型
     * @return {void}
     */
 compare.closeIsolateElementsByType(Engine.Plugins.CompareComponentType.added);
```
### clearIsolation
取消所有元素的隔离

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 取消所有元素隔离
     * @clearIsolation
     * @return {void}
     */
 compare.clearIsolation();
```

## 差异数据管理
### getAddedList
   获取新增的元素数组
   
   | 名称    | 说明         | 类型       | 是否必须 | 示例            |
   | ----- | ---------- | -------- | ---- | ------------- |
   | 无 |  | |
   
   | 返回值说明  | 类型        | 示例                                      |
   | ------ | --------- | --------------------------------------- |
   | 新增的元素数组 |  数组 Array| ["M123_123"]|
   
   调用方式：
   
   ```javascript
       /**
        * 获取新增的元素数组
        * @getAddedList
        * @return {array} 新增的元素数组
        */
         compare.getAddedList(); 
   ```
### getDeletedList
获取移除的元素数组

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 移除的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取移除的元素数组
     * @getDeletedList
     * @return {array} 移除的元素数组
     */
      compare.getDeletedList(); 
```
### getChangedList
获取变更的元素数组

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取变更的元素数组
     * @getChangedList
     * @return {array} 变更的元素数组
     */
      compare.getChangedList(); 
```
### getNoChangedList
获取未变更的元素数组（不含新增和删除）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 未变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取未变更的元素数组（不含新增和删除）
     * @getNoChangedList
     * @return {array} 未变更的元素数组
     */
      compare.getNoChangedList(); 
```
### getNewChangedList
获取新场景中变更的元素数组（不含新增和删除）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 新场景中变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取新场景中变更的元素数组（不含新增和删除）
     * @getNewChangedList
     * @return {array} 新场景中变更的元素数组
     */
      compare.getNewChangedList(); 
```
### getOldChangedList
获取旧场景中变更的元素数组 （不含新增和删除）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 旧场景中变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取旧场景中变更的元素数组 （不含新增和删除）
     * @getOldChangedList
     * @return {array} 旧场景中变更的元素数组
     */
      compare.getOldChangedList(); 
```
### getNewNoChangedList
获取新场景中未变更的元素数组 （不含新增和删除）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 新场景中变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取新场景中未变更的元素数组 （不含新增和删除）
     * @getNewNoChangedList
     * @return {array} 新场景中变更的元素数组
     */
      compare.getNewNoChangedList(); 
```
### getOldNoChangedList
获取旧场景中未变更的元素数组 （不含新增和删除）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 旧场景中未变更的元素数组 |  数组 Array| ["M123_123"]|

调用方式：

```javascript
    /**
     * 获取旧场景中未变更的元素数组 （不含新增和删除）
     * @getOldNoChangedList
     * @return {array} 旧场景中未变更的元素数组
     */
      compare.getOldNoChangedList(); 
```
### getElementsAttribute
通过元素key获取元素的属性

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| key | 元素key | 字符串 string | 是    | M123456_123456  |
| callback | 回调函数 | 函数 function | 是    | function(){} |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 获取元素的属性
     * @getComponentAttribute
     * @param {string} key 元素的key
     * @param {function} callback 回调函数
     * @return {void}
     */
 compare.getElementsAttributeByKey("M123_234567",function(result){console.log(result)});
```
### getContrastDetails
获取元素对比的详细信息

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| oldKey | 旧场景中元素的key | 字符串 string | 是    | M123456_123456  |
| newKey | 新场景中元素的key | 字符串 string | 是    | M123456_123456  |
| callback | 回调函数 | 函数 function | 是    | function(){} |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 获取元素对比的详细信息
     * @getContrastDetails
     * @param {string} oldKey 旧场景中元素的key
     * @param {string} newKey 新场景中元素的key
     * @param {function} callback 回调函数
     * @return {void}
     */
 compare.getContrastDetails("M123_234567","M456_456",function(result){console.log(result)});
```
## 差异材质管理
### setAddedColor
设置新增的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数字 number 值域(0x000000-0xffffff)| 是    | 0x00ff00 |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度)| 否    | 0.50 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |   | 

调用方式：

```javascript
    /**
     * 设置新增的元素的覆盖颜色
     * @setAddedColor
     * @param {number} color 16进制颜色数值
     * @param {number} opacity 不透明度 0-1
     * @return {void}
     */
      compare.setAddedColor(0x00ff00, 0.50); 
```
### getAddedColor
获取新增的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 颜色 | 数字 number |  0x00ff00 |
| 不透明度 | 数字 number |  0.50 |

调用方式：

```javascript
    /**
     * 获取新增的元素的覆盖颜色
     * @getAddedColor
     * @return {number} 16进制颜色数值
     */
      compare.getAddedColor(); 
```

### setChangedColor
设置变更的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数字 number 值域(0x000000-0xffffff)| 是    | 0x00ff00 |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度)| 否    | 0.50 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |   | 

调用方式：

```javascript
    /**
     * 设置变更的元素的覆盖颜色
     * @setChangedColor
     * @param {number} color 16进制颜色数值
     * @param {number} opacity 不透明度 0-1
     * @return {void}
     */
      compare.setChangedColor(0x00ff00, 0.50); 
```
### getChangedColor
获取变更的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 颜色 | 数字 number |  0x00ff00 |
| 不透明度 | 数字 number |  0.50 |

调用方式：

```javascript
    /**
     * 获取变更的元素的覆盖颜色
     * @getChangedColor
     * @return {number} 16进制颜色数值
     */
      compare.getChangedColor(); 
```

### setDeletedColor
设置移除的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| color | 颜色 | 数字 number 值域(0x000000-0xffffff)| 是    | 0x00ff00 |
| opacity | 不透明度 | 数字 number 值域(0-1,要求两位小数的精度)| 否    | 0.50 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |   | 

调用方式：

```javascript
    /**
     * 设置移除的元素的覆盖颜色
     * @setDeletedColor
     * @param {number} color 16进制颜色数值
     * @param {number} opacity 不透明度 0-1
     * @return {void}
     */
      compare.setDeletedColor(0x00ff00, 0.50); 
```
### getDeletedColor
获取移除的元素的覆盖颜色

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 颜色 | 数字 number |  0x00ff00 |
| 不透明度 | 数字 number |  0.50 |

调用方式：

```javascript
    /**
     * 获取移除的元素的覆盖颜色
     * @getDeletedColor
     * @return {number} 16进制颜色数值
     */
      compare.getDeletedColor(); 
```

## Viewer、工具栏、UI相关
### getOldViewer
获取旧场景的viewer实例化对象

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 旧场景的viewer实例化对象 | Engine.Viewer |   |


调用方式：

```javascript
    /**
     * 获取旧场景的viewer实例化对象
     * @getOldViewer
     * @return {Engine.Viewer}  旧场景的viewer实例化对象
     */
      compare.getOldViewer(); 
```
### getNewViewer
获取新场景的viewer实例化对象

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 新场景的viewer实例化对象 | Engine.Viewer |   |


调用方式：

```javascript
    /**
     * 获取新场景的viewer实例化对象
     * @getNewViewer
     * @return {Engine.Viewer}  新场景的viewer实例化对象
     */
      compare.getNewViewer(); 
```
### getOldToolbar
获取旧场景的ToolBar实例化对象

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 旧场景的ToolBar实例化对象 | Engine.ToolBar |   |


调用方式：

```javascript
    /**
     * 获取旧场景的ToolBar实例化对象
     * @getOldToolbar
     * @return {Engine.ToolBar}  旧场景的ToolBar实例化对象
     */
      compare.getOldToolbar(); 
```
### getNewToolbar
获取新场景的ToolBar实例化对象

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 新场景的ToolBar实例化对象 | Engine.ToolBar |   |


调用方式：

```javascript
    /**
     * 获取新场景的ToolBar实例化对象
     * @getNewToolbar
     * @return {Engine.ToolBar}  新场景的ToolBar实例化对象
     */
      compare.getNewToolbar(); 
```

### showOldContrastDetails
显示元素对比的详细信息并打开对应面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| oldKey | 旧场景中元素的key | 字符串 string | 是    | M123456_123456  |


| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 显示元素对比的详细信息并打开对应面板
     * @showOldContrastDetails
     * @param {string} oldKey 旧场景中元素的key
     * @return {void}
     */
 compare.showOldContrastDetails("M123_234567");
```
### showNewContrastDetails
显示元素对比的详细信息并打开对应面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| newKey | 新场景中元素的key | 字符串 string | 是    | M123456_123456  |


| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  | |

调用方式：

```javascript
    /**
     * 显示元素对比的详细信息并打开对应面板
     * @showNewContrastDetails
     * @param {string} newKey 新场景中元素的key
     * @return {void}
     */
 compare.showNewContrastDetails("M123_234567");
```

### showOldContrastDetailsWindow
   打开旧场景的元素对比详情面板
   
   | 名称    | 说明         | 类型       | 是否必须 | 示例            |
   | ----- | ---------- | -------- | ---- | ------------- |
   | 无 |  | |
   
   | 返回值说明  | 类型        | 示例                                      |
   | ------ | --------- | --------------------------------------- |
   | 无 |  |   |
   
   
   调用方式：
   
   ```javascript
       /**
        * 打开旧场景的元素对比详情面板
        * @showOldContrastDetailsWindow
        * @return {void}
        */
         compare.showOldContrastDetailsWindow(); 
   ```
### showNewContrastDetailsWindow
打开新场景的元素对比详情面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 打开新场景的元素对比详情面板
     * @showNewContrastDetailsWindow
     * @return {void}
     */
      compare.showNewContrastDetailsWindow(); 
```
### hideOldContrastDetailsWindow
关闭旧场景的元素对比详情面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 关闭旧场景的元素对比详情面板
     * @hideOldContrastDetailsWindow
     * @return {void}
     */
      compare.hideOldContrastDetailsWindow(); 
```
### hideNewContrastDetailsWindow
关闭新场景的元素对比详情面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 关闭旧场景的元素对比详情面板
     * @hideNewContrastDetailsWindow
     * @return {void}
     */
      compare.hideNewContrastDetailsWindow(); 
```
### showContrastDetailsWindow
打开元素对比详情面板（如果有，同时打开新旧两个）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 打开元素对比详情面板（如果有，同时打开新旧两个）
     * @showContrastDetailsWindow
     * @return {void}
     */
      compare.showContrastDetailsWindow(); 
```
### hideContrastDetailsWindow
关闭元素对比详情面板 （如果有，同时关闭新旧两个）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 关闭元素对比详情面板 （如果有，同时关闭新旧两个）
     * @hideContrastDetailsWindow
     * @return {void}
     */
      compare.hideContrastDetailsWindow(); 
```
### showOldCompareWindow
打开旧场景的数据集对比结果面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 打开旧场景的数据集对比结果面板
     * @showOldCompareWindow
     * @return {void}
     */
      compare.showOldCompareWindow(); 
```
### showNewCompareWindow
打开新场景的数据集对比结果面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
    /**
     * 打开新场景的数据集对比结果面板
     * @showNewCompareWindow
     * @return {void}
     */
      compare.showNewCompareWindow(); 
```
### hideOldCompareWindow
隐藏旧场景的数据集对比结果面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 隐藏旧场景的数据集对比结果面板
     * @hideOldCompareWindow
     * @return {void}
     */
      compare.hideOldCompareWindow(); 
```
### hideNewCompareWindow
隐藏新场景的数据集对比结果面板

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 隐藏新场景的数据集对比结果面板
     * @hideNewCompareWindow
     * @return {void}
     */
      compare.hideNewCompareWindow(); 
```
### showCompareWindow
打开数据集对比结果面板（如果有，同时打开新旧两个）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 打开数据集对比结果面板（如果有，同时打开新旧两个）
     * @showCompareWindow
     * @return {void}
     */
      compare.showCompareWindow(); 
```
### hideCompareWindow
隐藏数据集对比结果面板（如果有，同时隐藏新旧两个）

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 |  | |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  |   |


调用方式：

```javascript
    /**
     * 隐藏数据集对比结果面板（如果有，同时隐藏新旧两个）
     * @hideCompareWindow
     * @return {void}
     */
      compare.hideCompareWindow(); 
```


# 文字绘制

## 初始化

| 初始化参数 | 说明          | 类型   | 是否必填 |
| ---------- | ------------- | ------ | -------- |
| viewer     | viewer3D 实例 | object | Y        |

调用示例

```javascript
const textLoader = new Engine.Plugins.TextLoader({
	viewer: viewer3D,
});
```

## 方法

### addText

增加文本

| 名称         | 说明           | 类型                 | 是否必须 | 补充说明                                               |
| ------------ | -------------- | -------------------- | -------- | ------------------------------------------------------ |
| opt          | 文本选项       | object               | Y        | ---                                                    |
| opt.text     | 文字           | string               | Y        | ---                                                    |
| opt.fontName | 字体名称的拼音 | string               | Y        | 仅支持楷体(kaiti),宋体(songti),黑体(heiti),隶书(lishu) |
| opt.fontSize | 文字大小       | number               | N        | 默认 100                                               |
| opt.color    | 颜色           | string               | N        | 默认#ff0000                                            |
| opt.matrix   | 文字矩阵       | typeof THREE.Matrix4 | N        | 不要和其他改变位置和旋转的参数混用                     |
| opt.position | 位置数组       | number[]             | N        | ---                                                    |
| opt.rotation | 旋转数组       | number[]             | N        | ---                                                    |

| 返回值说明   | 类型                                                                   | 补充说明            |
| ------------ | ---------------------------------------------------------------------- | ------------------- |
| Promise 对象 | Promise<{code: "success", id: string} or {code: "error", err: object}> | 成功时会返回文字 id |

示例

```javascript
textLoader.addText({
	text: "盈嘉互联",
	fontName: "kaiti",
	fontSize: 10000,
	color: "#ff00ff",
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 添加文字标签 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/textMark`)" href="">去体验</a> |

### removeText

移除文本

| 名称 | 说明    | 类型   | 是否必须 |
| ---- | ------- | ------ | -------- |
| id   | 文字 id | string | Y        |

示例

```javascript
textLoader.removeText("I-am-text-id");
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 移除文字标签 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/textMark`)" href="">去体验</a> |

### setPosition

设置文字位置

| 名称 | 说明       | 类型     | 是否必须 |
| ---- | ---------- | -------- | -------- |
| id   | 文字 id    | string   | Y        |
| pos  | 三维坐标点 | number[] | Y        |

示例

```javascript
textLoader.setPosition("id", [1000, 2000, 3000]);
```

### setMatrix

设置文字矩阵

| 名称 | 说明    | 类型                 | 是否必须 |
| ---- | ------- | -------------------- | -------- |
| id   | 文字 id | string               | Y        |
| mat  | 矩阵    | typeof THREE.Matrix4 | Y        |

```javascript
textLoader.setMatrix("id", new THREE.Matrix4());
```

### setRotation

设置旋转

| 名称   | 说明     | 类型     | 是否必须 |
| ------ | -------- | -------- | -------- |
| id     | 文字 id  | string   | Y        |
| rotate | 旋转矩阵 | number[] | Y        |

```javascript
textLoader.setRotation("id", [Math.PI, 0, 0]);
```

### getTextIDs

获取文字 id

示例

```javascript
textLoader.getTextIDs();
```

### dragText

拖拽文字

| 名称 | 说明    | 类型   | 是否必须 |
| ---- | ------- | ------ | -------- |
| id   | 文字 id | string | Y        |

示例

```javascript
textLoader.dragText(id);
```

### saveDragText

保存拖拽结果

示例

```javascript
textLoader.saveDragText();
```


# 路网绘制

在添加路网之前，需要初始化路网

## 示例

从初始化到初始化路网、到获取最短路径、显示最短路径的示例

```javascript
let roadNet = new Engine.Plugins.RoadNetManager(viewer3D);
window.roadNet = roadNet;
roadNet.initRoadNetByDataSetKey("M1601286135625").then((rep) => {
	console.log("111");
	roadNet.getShortestPath("R1608541754961", [-12723, -5555, 100], [-1507, -9692, 100]).then((data) => {
		window.www = data;
		data.data.key = "abc";
		roadNet.addShortestPathByPoints(www.data, {
			color: new Engine.Color("red"),
			width: 1,
			block: false,
		});
	});
});
```

## 初始化

| 初始化参数 | 说明          | 类型   | 是否必填 |
| ---------- | ------------- | ------ | -------- |
| viewer3D   | viewer3D 实例 | object | Y        |

调用示例

```javascript
const roadNet = new Engine.Plugins.RoadNetManager(viewer3D);
```

## 方法

### initRoadNetByDataSetKey

通过数据集 key 初始化路网

| 参数     | 说明     | 类型   | 是否必填 | 示例             |
| -------- | -------- | ------ | -------- | ---------------- |
| dataSetId | 数据集 key | string | Y        | "M1601286135625" |

| 返回值说明 | 类型                    |
| ---------- | ----------------------- |
| Promise    | <Promise<{}, {string}>> |

调用示例

```javascript
/**
 * 通过数据集key初始化路网
 * @function initRoadNetByDataSetKey
 * @param {string} dataSetId  数据集key
 * @return {Promise} 初始化完成触发then，出错触发catch，错误原因为catch的参数
 */
let promise = roadNet.initRoadNetByDataSetKey("M1601286135625");
```

### getRoadNetInfoListByDataSetKey

通过数据集 key 获取路网信息

| 参数     | 说明     | 类型   | 是否必填 | 示例             |
| -------- | -------- | ------ | -------- | ---------------- |
| dataSetId | 数据集 key | string | Y        | "M1601286135625" |

| 返回值说明 | 类型                         |
| ---------- | ---------------------------- |
| 路网信息   | Object: {路网 key：路网信息} |

调用示例

```javascript
/**
 * 通过数据集key获取路网信息
 * @function getRoadNetInfoListByDataSetKey
 * @param {string} key  数据集key
 * @return {Object} {路网key：路网信息}
 */
roadNet.getRoadNetInfoListByDataSetKey("M123");
```

### addRoadNetByKey

添加路网到场景中

| 参数            | 说明                     | 类型   | 是否必填 | 示例              |
| --------------- | ------------------------ | ------ | -------- | ----------------- |
| key             | 路网 key                 | string | Y        | "R1601286135625"  |
| parameter       | 显示的参数               | Object | Y        | "R1601286135625"  |
| parameter.color | 路网颜色                 | Object | Y        | new Engine.Color() |
| parameter.width | 路网宽度 默认 1          | Object | N        | 2                 |
| parameter.block | 路网是否被遮挡 默认 true | Object | N        | false             |

| 返回值说明 | 类型                    |
| ---------- | ----------------------- |
| Promise    | <Promise<{}, {string}>> |

调用示例

```javascript
/**
 * 添加路网到场景中
 * @function addRoadNetByKey
 * @param {string} key  路网key
 * @param {Object} [parameter]  显示的参数
 * @param {Engine.Color} [parameter.color]  路网颜色
 * @param {number} [parameter.width]  路网宽度 默认1
 * @param {boolean} [parameter.block]  路网是否被遮挡 默认true
 * @return {Promise} 添加完成触发then，出错触发catch，错误原因为catch的参数
 */
roadNet.addRoadNetByKey("R123", {
	color: new Engine.Color("red"),
	width: 1,
	block: false,
});
```

### removeRoadNetByKey

从场景中移除路网

| 参数 | 说明     | 类型   | 是否必填 | 示例             |
| ---- | -------- | ------ | -------- | ---------------- |
| key  | 路网 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 从场景中移除路网
 * @function removeRoadNetByKey
 * @param {string} key  路网key
 * @return {void}
 */
roadNet.removeRoadNetByKey("R123");
```

### showRoadNetByKey

显示路网

| 参数 | 说明     | 类型   | 是否必填 | 示例             |
| ---- | -------- | ------ | -------- | ---------------- |
| key  | 路网 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 显示路网
 * @function showRoadNetByKey
 * @param {string} key  路网key
 * @return {void}
 */
roadNet.showRoadNetByKey("R123");
```

### hideRoadNetByKey

隐藏路网

| 参数 | 说明     | 类型   | 是否必填 | 示例             |
| ---- | -------- | ------ | -------- | ---------------- |
| key  | 路网 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 隐藏路网
 * @function hideRoadNetByKey
 * @param {string} key  路网key
 * @return {void}
 */
roadNet.hideRoadNetByKey("R123");
```

### setRoadNetColorByKey

设置路网颜色

| 参数  | 说明     | 类型   | 是否必填 | 示例              |
| ----- | -------- | ------ | -------- | ----------------- |
| key   | 路网 key | string | Y        | "R1601286135625"  |
| color | 路网颜色 | Object | Y        | new Engine.Color() |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置路网颜色
 * @function setRoadNetColorByKey
 * @param {string} key  路网key
 * @param {Engine.Color} color  颜色
 * @return {void}
 */
roadNet.setRoadNetColorByKey("R123", new Engine.Color());
```

### setRoadNetBlockByKey

设置路网是否被遮挡

| 参数  | 说明           | 类型   | 是否必填 | 示例             |
| ----- | -------------- | ------ | -------- | ---------------- |
| key   | 路网 key       | string | Y        | "R1601286135625" |
| block | 路网是否被遮挡 | Object | Y        | false            |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置路网是否被遮挡
 * @function setRoadNetBlockByKey
 * @param {string} key  路网key
 * @param {boolean} block  是否被遮挡
 * @return {void}
 */
roadNet.setRoadNetBlockByKey("R123", true);
```

### setRoadNetLineWidthByKey

设置路网线宽

| 参数  | 说明     | 类型   | 是否必填 | 示例             |
| ----- | -------- | ------ | -------- | ---------------- |
| key   | 路网 key | string | Y        | "R1601286135625" |
| width | 路网宽度 | Object | Y        | 2                |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置路网线宽
 * @function setRoadNetLineWidthByKey
 * @param {string} key  路网key
 * @param {number} width  宽度
 * @return {void}
 */
roadNet.setRoadNetLineWidthByKey("R123", 2);
```

### removeShortestPathByKey

从场景中移除最短路径

| 参数 | 说明         | 类型   | 是否必填 | 示例             |
| ---- | ------------ | ------ | -------- | ---------------- |
| key  | 最短路径 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 从场景中移除最短路径
 * @function removeShortestPathByKey
 * @param {string} key  最短路径key
 * @return {void}
 */
roadNet.removeShortestPathByKey("R123");
```

### showShortestPathByKey

显示最短路径

| 参数 | 说明         | 类型   | 是否必填 | 示例             |
| ---- | ------------ | ------ | -------- | ---------------- |
| key  | 最短路径 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 显示最短路径
 * @function showShortestPathByKey
 * @param {string} key  最短路径key
 * @return {void}
 */
roadNet.showShortestPathByKey("R123");
```

### hideShortestPathByKey

隐藏最短路径

| 参数 | 说明         | 类型   | 是否必填 | 示例             |
| ---- | ------------ | ------ | -------- | ---------------- |
| key  | 最短路径 key | string | Y        | "R1601286135625" |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 隐藏最短路径
 * @function hideShortestPathByKey
 * @param {string} key  最短路径key
 * @return {void}
 */
roadNet.hideShortestPathByKey("R123");
```

### setShortestPathColorByKey

设置最短路径颜色

| 参数  | 说明         | 类型   | 是否必填 | 示例              |
| ----- | ------------ | ------ | -------- | ----------------- |
| key   | 最短路径 key | string | Y        | "R1601286135625"  |
| color | 最短路径颜色 | Object | Y        | new Engine.Color() |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置最短路径颜色
 * @function setShortestPathColorByKey
 * @param {string} key  最短路径key
 * @param {Engine.Color} color  颜色
 * @return {void}
 */
roadNet.setShortestPathColorByKey("R123", new Engine.Color());
```

### setShortestPathBlockByKey

设置最短路径是否被遮挡

| 参数  | 说明               | 类型   | 是否必填 | 示例             |
| ----- | ------------------ | ------ | -------- | ---------------- |
| key   | 最短路径 key       | string | Y        | "R1601286135625" |
| block | 最短路径是否被遮挡 | Object | Y        | false            |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置最短路径是否被遮挡
 * @function setShortestPathBlockByKey
 * @param {string} key  最短路径key
 * @param {boolean} block  是否被遮挡
 * @return {void}
 */
roadNet.setShortestPathBlockByKey("R123", true);
```

### setShortestPathLineWidthByKey

设置最短路径线宽

| 参数  | 说明         | 类型   | 是否必填 | 示例             |
| ----- | ------------ | ------ | -------- | ---------------- |
| key   | 最短路径 key | string | Y        | "R1601286135625" |
| width | 最短路径宽度 | Object | Y        | 2                |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 设置最短路径线宽
 * @function setShortestPathLineWidthByKey
 * @param {string} key  最短路径key
 * @param {number} width  宽度
 * @return {void}
 */
roadNet.setShortestPathLineWidthByKey("R123", 2);
```

### getShortestPath

获取最短路径

| 参数  | 说明                      | 类型     | 是否必填 | 示例             |
| ----- | ------------------------- | -------- | -------- | ---------------- |
| key   | 路网 key                  | string   | Y        | "R123"           |
| start | 起点坐标 （数据集局部坐标） | number[] | Y        | [1000,2000,3000] |
| end   | 终点坐标 （数据集局部坐标） | number[] | Y        | [1000,2000,3000] |
| type  | 路网类型                  | string   | N        | "topo"           |

| 返回值说明 | 类型              |
| ---------- | ----------------- |
| Promise    | <Promise<{}, {}>> |

调用示例

```javascript
/**
 * 获取最短路径
 * @function getShortestPath
 * @param {string} key  路网key
 * @param {array} start  起点坐标 （数据集局部坐标）
 * @param {array} end  终点坐标 （数据集局部坐标）
 * @param {string} type  路网类型，默认topo
 * @return {Promise} 初始化完成触发then，出错触发catch，参数为对象，code标记状态
 * 成功示例：{
                            code: "success",
                            data: {
                                routeKey: key,
                                points: data.data
                            },
                            start,
                            end
                        }
 * 失败示例：{
                        code: "error",
                        detail: err,
                        start,
                        end
                    }
 */
roadNet.getShortestPath("R123456789", [1000, 2000, 3000], [4000, 5000, 6000], "topo");
```

### addShortestPathByPoints

添加最短路径到场景中

| 参数            | 说明                      | 类型   | 是否必填 | 示例              |
| --------------- | ------------------------- | ------ | -------- | ----------------- |
| data            | 路径数据                  | string | Y        |                   |
| data.routeKey   | 路径数据                  | string | Y        | "R1601286135625"  |
| data.points     | 路径点                    | Array  | Y        | [[1,2,3],[4,5,6]] |
| data.key        | 路径的 key ，默认随机生成 | string | Y        | "key123"          |
| parameter       | 显示的参数                | Object | Y        |                   |
| parameter.color | 路网颜色                  | Object | Y        | new Engine.Color() |
| parameter.width | 路网宽度 默认 1           | Object | N        | 2                 |
| parameter.block | 路网是否被遮挡 默认 true  | Object | N        | false             |

| 返回值说明 | 类型                    |
| ---------- | ----------------------- |
| Promise    | <Promise<{}, {string}>> |

示例

```javascript
/**
 * 添加最短路径到场景中
 * @function addShortestPathByPoints
 * @param {Object} [data]  路径数据
 * @param {Object} [data.routeKey]  对应的路网key
 * @param {Object} [data.points]  路径点
 * @param {Object} [data.key]  路径的key，默认随机生成
 * @param {Object} [parameter]  显示的参数
 * @param {Engine.Color} [parameter.color]  路网颜色
 * @param {number} [parameter.width]  路网宽度 默认1
 * @param {boolean} [parameter.block]  路网是否被遮挡 默认true
 * @return {Promise} 添加完成触发then，出错触发catch
 */
roadNet.addShortestPathByPoints(
	{
		routeKey: "R123",
		key: "123",
		points: [
			[, 1, 2, 3],
			[4, 5, 6],
		],
	},
	{
		color: new Engine.Color("red"),
		width: 1,
		block: false,
	}
);
```

### roamByShortestPathData

按最短路径漫游

| 参数                      | 说明                                                                 | 类型     | 是否必填 | 示例              |
| ------------------------- | -------------------------------------------------------------------- | -------- | -------- | ----------------- |
| data                      | 路径数据                                                             | string   | Y        |                   |
| data.routeKey             | 路径数据                                                             | string   | Y        | "R1601286135625"  |
| data.points               | 路径点                                                               | Array    | Y        | [[1,2,3],[4,5,6]] |
| data.key                  | 路径的 key ，默认随机生成                                            | string   | Y        | "key123"          |
| options                   | 显示的参数                                                           | Object   | Y        |                   |
| options.speed             | 漫游的速度，每秒钟移动的单位。默认为 1000，即 1 秒钟移动 1000 个单位 | number   | N        | 2000              |
| options.frameTime         | 帧周期，每秒钟重复的次数 默认 14                                     | number   | N        | 2                 |
| options.height            | 漫游时在路径上增加的高度 默认 0                                      | number   | N        | 100               |
| options.callbackProcess   | 每一帧的回调                                                         | function | N        | function(){}      |
| options.callbackFinish    | 完成关键帧的回调                                                     | function | N        | function(){}      |
| options.callbackAllFinish | 全部完成的回调                                                       | function | N        | function(){}      |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

示例

```javascript
/**
 * 按最短路径漫游
 * @function roamByShortestPathData
 * @param {Object} [data]  路径数据
 * @param {Object} [data.routeKey]  对应的路网key
 * @param {Object} [data.points]  路径点
 * @param {Object} [options]  显示的参数
 * @param {number} [options.speed]  漫游的速度，每秒钟移动的单位。默认为1000，即1秒钟移动1000个单位
 * @param {number} [options.frameTime]  帧周期，每秒钟重复的次数 默认14
 * @param {number} [options.height]  漫游时在路径上增加的高度 默认0
 * @param {function} [options.callbackProcess]  每一帧的回调
 * @param {function} [options.callbackFinish]  完成关键帧的回调
 * @param {function} [options.callbackAllFinish]  全部完成的回调
 * @return {void}
 */
roadNet.roamByShortestPathData(
	{
		routeKey: "R123",
		key: "123",
		points: [
			[, 1, 2, 3],
			[4, 5, 6],
		],
	},
	{
		speed: 2000,
		frameTime: 10,
		height: 1500,
	}
);
```

### stopRoam

停止最短路径漫游

| 参数 | 说明 | 类型 | 是否必填 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 停止最短路径漫游
 * @function stopRoam
 * @return {void}
 */
roadNet.stopRoam();
```

### update

更新场景中路网和路径。如果数据集矩阵有变化，则需要调用这个方法更新

| 参数 | 说明 | 类型 | 是否必填 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 |
| ---------- | ---- |
| 无         | null |

调用示例

```javascript
/**
 * 更新场景中路网和路径
 * @function update
 * @return {void}
 */
roadNet.update();
```


# 二三维联动插件使用说明


## 使用方法

### html

需要引入对应的资源文件

```html
<head>
  <link rel="stylesheet" type="text/css" href="ENGINEUI.min.css" />
  <link rel="stylesheet" type="text/css" href="engineui-linkage.min.css" />
  <link rel="stylesheet" type="text/css" href="lobibox.css" />
  <link rel="stylesheet" type="text/css" href="viewer2D.css" />
</head>
<body>
  <!--id随意，宽高自己指定，但不能太小-->
  <div id="linkage" style="width: 95vw; height: 95vh;"></div>
  <script src="Engine.min.js"></script>
  <script src="BOS2D.min.js"></script>
  <script src="ENGINEUI.min.js"></script>
  <!--必须最后引入-->
  <script src="engineui-linkage.min.js"></script>
  <script>
    const linkage = new Linkage({
      Engine: window.Engine,
      BOS2D: window.BOS2D,
      ENGINEUI: window.ENGINEUI,
      selector: "#linkage", // 插件会插入到这个dom内部
      host: "//engine-alpha.weigb.com", // 对应viewer3D初始化参数里的host
      token: "", //token
      onInitComplete: () => {
        // 由于涉及到异步初始化，如果想在一开始就获取到如下实例，需要用这个方法
        // console.log('test: ', linkage.viewer3D, linkage.viewer2D, linkage.engineui)
      }
    });
    linkage.addView("M1577676674083", "enginealpha","token");
  </script>
</body>
```

### 注意的点

* 资源引入顺序，注意插件的script必须最后引入
* viewer3D、viewer2D、engineui实例分别为 `linkage.viewer3D` `linkage.viewer2D` `linkage.engineui`
* addView, removeView方法不能直接调用viewer3D的，而是要改用 `linkage.addView` `linkage.removeView`，方法签名不变


# 水面效果配置类

位于：Engine.Plugins.WaterEffectConfig

## 实例化

```javascript
var config = new Engine.Plugins.WaterEffectConfig();
```

## 属性

### boundary

```javascript
/**
 * 水面边界点
 * @property {Array}  boundary
 */
```

### color

```javascript
/**
 * 材质对象
 * @property {Color}  color
 */
```

### scale

```javascript
/**
 * 波纹系数
 * @property {Number}  scale 默认4
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

### xDirection

```javascript
/**
 * 水平流速
 * @property {Number}  xDirection 默认1
 */
```

### yDirection

```javascript
/**
 * 垂直流速
 * @property {Number}  yDirection 默认1
 */
```

### height

```javascript
/**
 * 水面高度
 * @property {Number}  height 默认0
 */
```

### geometry

```javascript
/**
 * 几何体
 * @property {BufferGeomtry}  geometry 默认null
 */
```

### reflectivity

```javascript
/**
 * 反射和折射的混合比例，1为全反射，无折射。0为全折射，无反射
 * @property {Number}  reflectivity 默认1
 */
```

### reflectorTexturePosition

```javascript
/**
 * 反射面空间位置
 * @property {Number}  reflectorTexturePosition 默认{x:0,y:0,z:0}
 */
```

### refractorTexturePosition

```javascript
/**
 * 折射面空间位置
 * @property {Number}  refractorTexturePosition 默认{x:0,y:0,z:0}
 */
```

# 水面效果类

位于：Engine.Plugins.WaterEffect

## 实例化

```javascript
var config = new Engine.Plugins.WaterEffectConfig();
config.viewer = viewer3D.getViewerImpl();
var pt1 = {
	x: -1000,
	y: -1000,
};
var pt2 = {
	x: 2000,
	y: -1000,
};
var pt3 = {
	x: 2000,
	y: 3000,
};
var pt4 = {
	x: -1000,
	y: 3000,
};
var waterBoundary = [pt1, pt2, pt3, pt4];
config.boundary = waterBoundary;
var water = new Engine.Plugins.WaterEffect(config);
```

## 属性

### boundary

### color

## 方法

### getBoundary

获取边界

| 返回值说明 | 类型       | 示例                  |
| ---------- | ---------- | --------------------- |
| 水面边界点 | 数组 Array | [{x:1,y:1},{x:2,y:2}] |

调用方式：

```javascript
/**
 * 获取边界点
 * @function getBoundary
 * @return {Array} 水面边界点
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getBoundary();
```

### getColor

获取水面颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 水面颜色   | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取水面颜色
 * @function  getColor
 * @return {Color} 水面颜色
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getColor();
```

### setColor

设置水面颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置水面颜色
 * @function setColor
 * @param {Engine.Color} color 水面颜色
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setColor(new Engine.Color("#00ff00"));
```

### getScale

获取波纹系数

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 波纹系数   | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取波纹系数
 * @function  getScale
 * @return {Number} 波纹系数
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getScale();
```

### setScale

设置波纹系数

| 名称  | 说明     | 类型        | 是否必须 | 示例 |
| ----- | -------- | ----------- | -------- | ---- |
| scale | 波纹系数 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置波纹系数
 * @function setScale
 * @param {Number} scale 波纹系数
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setScale(4);
```

### getXDirection

获取水平流速

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 水平流速   | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取水平流速
 * @function  getXDirection
 * @return {Number} 水平流速
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getXDirection();
```

### setXDirection

设置水平流速

| 名称       | 说明     | 类型        | 是否必须 | 示例 |
| ---------- | -------- | ----------- | -------- | ---- |
| xDirection | 水平流速 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置水平流速
 * @function setXDirection
 * @param {Number} xDirection 水平流速
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setXDirection(4);
```

### getYDirection

获取垂直流速

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 垂直流速   | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取水平流速
 * @function  getYDirection
 * @return {Number} 垂直流速
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getYDirection();
```

### setYDirection

设置垂直流速

| 名称       | 说明     | 类型        | 是否必须 | 示例 |
| ---------- | -------- | ----------- | -------- | ---- |
| yDirection | 垂直流速 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置垂直流速
 * @function setYDirection
 * @param {Number} yDirection 垂直流速
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setYDirection(4);
```

### getHeight

获取水面高度

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 水面高度   | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取水面高度
 * @function getHeight
 * @return {Number} 水面高度
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getHeight();
```

### setHeight

设置水面高度

| 名称   | 说明     | 类型        | 是否必须 | 示例 |
| ------ | -------- | ----------- | -------- | ---- |
| height | 水面高度 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置水面高度
 * @function setHeight
 * @param {Number} height 水面高度
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setHeight(4);
```

### getGeometry

获取几何对象

| 返回值说明 | 类型                            | 示例                 |
| ---------- | ------------------------------- | -------------------- |
| 几何对象   | 对象 BufferGeometry 或 Geometry | THREE.BufferGeometry |

调用方式：

```javascript
/**
 * 获取几何对象
 * @function getGeometry
 * @return {BufferGeometry || Geometry} 几何体
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getGeometry();
```

### setGeometry

设置几何对象

| 名称     | 说明   | 类型                            | 是否必须 | 示例                 |
| -------- | ------ | ------------------------------- | -------- | -------------------- |
| geometry | 几何体 | 对象 BufferGeometry 或 Geometry | 是       | THREE.BufferGeometry |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置几何对象
 * @function setGeometry
 * @geometry {BufferGeometry || Geometry} geometry 几何体
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setGeometry(new THREE.BufferGeometry());
```

### getReflectivity

获取反射和折射比例

| 返回值说明         | 类型        | 示例 |
| ------------------ | ----------- | ---- |
| 获取反射和折射比例 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取反射和折射比例
 * @function getReflectivity
 * @return {Number} 反射和折射比例
 */
var water = new Engine.Plugins.WaterEffect(config);
var num = water.getReflectivity();
```

### setReflectivity

设置反射和折射比例

| 名称         | 说明           | 类型                 | 是否必须 | 示例 |
| ------------ | -------------- | -------------------- | -------- | ---- |
| reflectivity | 反射和折射比例 | 数值 Number 值域 0-1 | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置反射和折射比例
 * @function setReflectivity
 * @param {Number} reflectivity 反射和折射比例 值域0-1
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setReflectivity(0.5);
```

### getReflectorTexturePosition

获取反射贴图位置

| 返回值说明 | 类型        | 示例            |
| ---------- | ----------- | --------------- |
| 空间位置   | 对象 Object | {x:0,y:0,z:100} |

调用方式：

```javascript
/**
 * 获取反射贴图位置
 * @function  getReflectorTexturePosition
 * @return {Number} 空间位置
 */
var water = new Engine.Plugins.WaterEffect(config);
var position = water.getReflectorTexturePosition({ x: 0, y: 0, z: 100 });
```

### setReflectorTexturePosition

设置反射贴图位置

| 名称     | 说明     | 类型        | 是否必须 | 示例            |
| -------- | -------- | ----------- | -------- | --------------- |
| position | 空间位置 | 对象 Object | 是       | {x:0,y:0,z:100} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置反射贴图位置
 * @function setReflectorTexturePosition
 * @param {Object} position 空间位置
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setReflectorTexturePosition({ x: 0, y: 0, z: 100 });
```

### getRefractorTexturePosition

获取折贴图位置

| 返回值说明 | 类型        | 示例            |
| ---------- | ----------- | --------------- |
| 空间位置   | 对象 Object | {x:0,y:0,z:100} |

调用方式：

```javascript
/**
 * 获取折贴图位置
 * @function  getRefractorTexturePosition
 * @return {Number} 空间位置
 */
var water = new Engine.Plugins.WaterEffect(config);
var position = water.getRefractorTexturePosition({ x: 0, y: 0, z: 100 });
```

### setRefractorTexturePosition

设置折射贴图位置

| 名称     | 说明     | 类型        | 是否必须 | 示例            |
| -------- | -------- | ----------- | -------- | --------------- |
| position | 空间位置 | 对象 Object | 是       | {x:0,y:0,z:100} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置折射贴图位置
 * @function setRefractorTexturePosition
 * @param {Object} position 空间位置
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.setRefractorTexturePosition({ x: 0, y: 0, z: 100 });
```

### getWaterObject

获取水体对象

| 返回值说明 | 类型            | 示例       |
| ---------- | --------------- | ---------- |
| 水体对象   | 对象 THREE.Mesh | THREE.Mesh |

调用方式：

```javascript
/**
 * 获取水体对象
 * @function getWaterObject
 * @return {THREE.Mesh} 水体对象
 */
var water = new Engine.Plugins.WaterEffect(config);
water.getWaterObject();
```

### remove

移除水面效果

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 移除水面效果
 * @function remove
 * @return {void}
 */
var water = new Engine.Plugins.WaterEffect(config);
water.remove();
```


# 曲线动画效果配置类

位于：Engine.Plugins.Animation.CurveAnimationConfig

## 实例化

```javascript
let curveAnimationConfig = new Engine.Plugins.Animation.CurveAnimationConfig();
```

## 属性

### curves

```javascript
/**
 * 曲线对象的数组,应为ENGINE.Geometry.MeshLine或其子类.例如ENGINE.Geometry.SplineCurve
 * @property {Array}  curves
 */
```

### type

```javascript
/**
 * 曲线动画类型，“trail”为轨迹，“flow”为流动，默认为“trail”
 * @property {String}  type
 */
```

### time

```javascript
/**
 * 曲线动画完成一个动画周期所用时间，单位为毫秒（time和speed选填一项，若都填写则默认time有效）
 * @property {Number}  time
 */
```

### speed

```javascript
/**
 * 曲线动画速度,默认为10000，（time和speed选填一项，若都填写则默认time有效）
 * @property {Number} 动画速度，每秒前进的距离，距离单位与场景设置单位一致
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

### loop

```javascript
/**
 * 曲线动画是否循环，默认为false
 * @property {Boolean}  loop
 */
```

# 曲线动画效果类

位于：Engine.Plugins.Animation.CurveAnimation

## 实例化

| 名称                 | 说明             | 类型                      | 是否必须 | 示例                     |
| -------------------- | ---------------- | ------------------------- | -------- | ------------------------ |
| curveAnimationConfig | 曲线动画的配置项 | 对象 CurveAnimationConfig | 是       | new CurveAnimationConfig |

```javascript
// 构造曲线动画的配置项
let curveAnimationConfig = new Engine.Plugins.Animation.CurveAnimationConfig();
// 配置Viewer对象、曲线对象、动画时间、动画循环、动画类型等参数
curveAnimationConfig.viewer = viewer3D;
curveAnimationConfig.curves = path;
curveAnimationConfig.time = 5000;
curveAnimationConfig.loop = true;
// curveAnimationConfig.type = "flow";
curveAnimationConfig.type = "trail";
// 构造曲线动画对象
let curveAnimation = new Engine.Plugins.Animation.CurveAnimation(curveAnimationConfig);
// 播放动画
curveAnimation.play();
```

## 属性

## 方法

### getId

获取曲线动画 ID

| 返回值说明  | 类型          | 示例      |
| ----------- | ------------- | --------- |
| 曲线动画 ID | 字符串 String | "123-abc" |

调用方式：

```javascript
/**
 * 获取曲线动画ID
 * @function getId
 * @returns {String} 曲线动画ID
 */
curveAnimation.getId();
```

### getLoop

获取曲线动画是否循环

| 返回值说明       | 类型           | 示例 |
| ---------------- | -------------- | ---- |
| 曲线动画是否循环 | 布尔值 Boolean | true |

调用方式：

```javascript
/**
 * 获取曲线动画是否循环
 * @function getLoop
 * @returns {Boolean} 曲线动画是否循环
 */
curveAnimation.getLoop();
```

### setLoop

设置曲线动画是否循环

| 名称 | 说明             | 类型           | 是否必须 | 示例 |
| ---- | ---------------- | -------------- | -------- | ---- |
| loop | 曲线动画是否循环 | 布尔值 Boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线动画是否循环
 * @function setLoop
 * @param {Boolean} loop 曲线动画是否循环
 * @return {void}
 */
curveAnimation.setLoop(true);
```

### getCurves

获取曲线动画的曲线对象

| 返回值说明     | 类型       | 示例       |
| -------------- | ---------- | ---------- |
| 曲线对象的数组 | 数组 Array | [MeshLine] |

调用方式：

```javascript
/**
 * 获取曲线动画的曲线对象
 * @function getCurves
 * @returns {Array} 曲线对象的数组
 */
curveAnimation.getCurves();
```

### getTime

获取曲线动画时间

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 动画时间   | 数字 Number | 123  |

调用方式：

```javascript
/**
 * 获取曲线动画时间
 * @function getTime
 * @returns {Number} 动画时间，单位为毫秒
 */
curveAnimation.getTime();
```

### setTime

设置曲线动画时间

| 名称    | 说明                 | 类型        | 是否必须 | 示例 |
| ------- | -------------------- | ----------- | -------- | ---- |
| setTime | 动画时间，单位为毫秒 | 数字 Number | 是       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线动画时间
 * @function setTime
 * @param {Number} time 动画时间，单位为毫秒
 * @return {void}
 */
curveAnimation.setTime(1000);
```

### getSpeed

获取曲线动画速度

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 动画速度   | 数字 Number | 123  |

调用方式：

```javascript
/**
 * 获取曲线动画速度
 * @function getSpeed
 * @returns {Number} 动画速度
 */
curveAnimation.getSpeed();
```

### setSpeed

设置曲线动画速度

| 名称  | 说明                                                 | 类型        | 是否必须 | 示例 |
| ----- | ---------------------------------------------------- | ----------- | -------- | ---- |
| speed | 动画速度，每秒前进的距离，距离单位与场景设置单位一致 | 数字 Number | 是       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线动画速度
 * @function setSpeed
 *  @param {Number} speed 动画速度，每秒前进的距离，距离单位与场景设置单位一致
 *  @return {void}
 */
curveAnimation.setSpeed(1000);
```

### getType

获取曲线动画类型

| 返回值说明   | 类型          | 示例            |
| ------------ | ------------- | --------------- |
| 曲线动画类型 | 字符串 String | “trail”或“flow” |

调用方式：

```javascript
/**
 * 获取曲线动画类型
 * @function getType
 * @returns {String} 曲线动画类型
 */
curveAnimation.getType();
```

### setType

设置曲线动画类型

| 名称 | 说明     | 类型          | 是否必须 | 示例   |
| ---- | -------- | ------------- | -------- | ------ |
| type | 动画类型 | 字符串 String | 是       | “flow” |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线动画类型
 * @function setType
 * @param {String} type 动画类型，“trail”为轨迹，“flow”为流动，默认为“trail”
 * @return {void}
 */
curveAnimation.setType("trail");
```

### play

播放动画

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 播放动画
 * @function play
 * @return {void}
 */
curveAnimation.play();
```

### pause

暂停动画

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 暂停动画
 * @function pause
 * @return {void}
 */
curveAnimation.pause();
```

### stop

停止动画

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 停止动画
 * @function stop
 * @return {void}
 */
curveAnimation.stop();
```


# 骨骼动画配置类

位于：Engine.Plugins.Animation.SkeletalAnimationConfig

## 实例化

```javascript
var config = new Engine.Plugins.Animation.SkeletalAnimationConfig();
```

## 属性

### dataSetId

```javascript
/**
 * 数据集key
 * @property {string}
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Engine.Viewer}
 */
```

### rightDir

```javascript
/**
 * 数据集人物正方向
 * @property {Array}
 */
```

# 骨骼动画操作类

位于：Engine.Plugins.Animation.SkeletalAnimation

## 实例化

实例化需要在对应动画数据集加载完成之后。
当前类中移动距离的单位和场景保持一致，例如场景单位是“米”，那么一个单位代表一米。场景单位和第一个加载的数据集单位保持一致，可以通过实例化 Engine.Viewer 的 getSceneUnit()接口获取。

```javascript
let config = new Engine.Plugins.Animation.SkeletalAnimationConfig();
config.viewer = viewer3D;
config.dataSetId = "dataSetId";
let skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
```

## 动画操作方法

### getAnimationMixer

获取动画混合器

| 返回值说明 | 类型                 | 示例 |
| ---------- | -------------------- | ---- |
| 混合器     | THREE.AnimationMixer | null |

调用方式：

```javascript
/**
 * 获取动画混合器
 * @method getAnimationMixer
 * @return {THREE.AnimationMixer} 混合器
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getAnimationMixer();
```

### getTimeScale

获取时间尺度

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 时间尺度   | number | 0.5} |

调用方式：

```javascript
/**
 * 获取时间尺度
 * @method getTimeScale
 * @return {number}  时间尺度
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getTimeScale();
```

### setTimeScale

设置时间尺度

| 名称  | 说明     | 类型   | 是否必须 | 示例 |
| ----- | -------- | ------ | -------- | ---- |
| speed | 时间尺度 | number | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置时间尺度
 * @method setTimeScale
 * @param {number} speed 时间尺度。倍速播放动作，例：0会完全停止，0.5是动作变慢一半。2是两倍速度
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.setTimeScale(1);
```

### setWeight

设置动作的权重

| 名称   | 说明     | 类型   | 是否必须 | 示例  |
| ------ | -------- | ------ | -------- | ----- |
| name   | 动画名称 | string | 是       | "run" |
| weight | 权重     | number | 是       | 0.5   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置动作的权重
 * @method setWeight
 * @param {string} name 动画名称
 * @param {number} weight 权重，值域0-1
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.setWeight("run", 1);
```

### play

播放动作,同时取消暂停。

| 名称   | 说明                                                             | 类型   | 是否必须 | 示例  |
| ------ | ---------------------------------------------------------------- | ------ | -------- | ----- |
| name   | 动画名称                                                         | string | 是       | "run" |
| weight | 权重，默认为 1.为 1 时，停止其他动作，播放当前动作。否则直接播放 | number | 否       | 0.5   |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 播放动作，会停止其他动作。
 * @method play
 * @param {string} name 动作名称
 * @param {number} weight 权重，默认为1.为1时，停止其他动作，播放当前动作。否则直接播放。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.play("run");
```

### stop

停止当前动作

| 名称 | 说明                   | 类型   | 是否必须 | 示例  |
| ---- | ---------------------- | ------ | -------- | ----- |
| name | 动作名称，默认停止所有 | string | 否       | "run" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 停止当前动作。
 * @method stop
 * @param {string} name 动作名称，默认停止所有
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.stop();
```

### paused

暂停当前动作

| 名称 | 说明                                                                     | 类型   | 是否必须 | 示例  |
| ---- | ------------------------------------------------------------------------ | ------ | -------- | ----- |
| name | 动作名称，默认暂停所有或恢复所有。动作状态不一样时，按第一个获取到的动作 | string | 否       | "run" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 暂停当前动作。
 * @method paused
 * @param {string} name 动作名称，默认暂停所有或恢复所有。动作状态不一样时，按第一个获取到的动作。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.paused();
```

### deactivateAllActions

停止所有动作

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 停止所有动作。
 * @method deactivateAllActions
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.deactivateAllActions();
```

### activateAllActions

激活所有动作，同时取消暂停。

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 激活所有动作。播放第一个动作。
 * @method activateAllActions
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.activateAllActions();
```

### pauseAllActions

暂停所有动作

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 暂停所有动作。
 * @method pauseAllActions
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.pauseAllActions();
```

### getActiveActions

获取当前激活的动作列表

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型                    | 示例 |
| ---------- | ----------------------- | ---- |
| 激活的动作 | [THREE.AnimationAction] | 无   |

调用方式：

```javascript
/**
 * 获取当前激活的动作列表。
 * @method getActiveActions
 * @return {[THREE.AnimationAction]}  激活的动作列表
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getActiveActions();
```

### getActionByName

获取动作

| 名称 | 说明     | 类型   | 是否必须 | 示例  |
| ---- | -------- | ------ | -------- | ----- |
| name | 动画名称 | string | 是       | "run" |

| 返回值说明 | 类型                  | 示例 |
| ---------- | --------------------- | ---- |
| 激活的动作 | THREE.AnimationAction | null |

调用方式：

```javascript
/**
 * 获取动作。
 * @method getActionByName
 * @param {string} name 动画名称
 * @return {THREE.AnimationAction}  动作
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getActionByName();
```

### getActionNames

获取所有动作的名字

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明     | 类型  | 示例           |
| -------------- | ----- | -------------- |
| 动作的名称数组 | Array | ["run","walk"] |

调用方式：

```javascript
/**
 * 获取所有动作的名字。
 * @method getActionNames
 * @return {Array}  动作的名称数组
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getActionNames();
```

### transitionTo

从当前动作过渡到指定动作

| 名称        | 说明                   | 类型   | 是否必须 | 示例  |
| ----------- | ---------------------- | ------ | -------- | ----- |
| name        | 动画名称               | string | 是       | "run" |
| duration    | 过渡持续时间 ,单位毫秒 | number | 是       | 2     |
| immediately | 是否立即执行           | string | 否       | true  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 过渡到指定动画
 * @method transitionTo
 * @param {string} name 动画名称
 * @param {number} duration 过渡持续时间,单位毫秒
 * @param {boolean} immediately 是否立即执行，false时会等当前动作完成一次循环之后执行过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.transitionTo("run", 5);
```

### transitionTo

从当前动作过渡到指定动作

| 名称        | 说明         | 类型             | 是否必须 | 示例  |
| ----------- | ------------ | ---------------- | -------- | ----- |
| now         | 起始动作名称 | string           | 是       | "run" |
| to          | 目标动作名称 | string           | 是       | "run" |
| duration    | 过渡持续时间 | number ,单位毫秒 | 是       | 2     |
| immediately | 是否立即执行 | string           | 否       | true  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 动作之间过渡
 * @method transition
 * @param {string} now 起始动作名称
 * @param {string} to 目标动作名称
 * @param {number} duration 过渡持续时间,单位毫秒
 * @param {boolean} immediately 是否立即执行，false时会等当前动作完成一次循环之后执行过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.transition("run", "walk", 5);
```

## 数据集人物操作方法

### getRightDir

获取正方向

| 返回值说明       | 类型          | 示例          |
| ---------------- | ------------- | ------------- |
| 动画数据集的正方向 | THREE.Vector3 | {x:1,y:0,z:0} |

调用方式：

```javascript
/**
 * 获取正方向
 * @method getRightDir
 * @return {THREE.Vector3}  动画数据集的正方向（人物的面向方向）。
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.getRightDir();
```

### setRightDir

设置正方向

| 名称 | 说明             | 类型                   | 是否必须 | 示例                    |
| ---- | ---------------- | ---------------------- | -------- | ----------------------- |
| v3   | 动画数据集的正方向 | THREE.Vector3 或 Array | 是       | {x:1,y:0,z:0} 或[0,1,0] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置正方向
 * @method setRightDir
 * @param {THREE.Vector3} v3 动画数据集的正方向（人物的面向方向）。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.setRightDir([0, 1, 0]);
```

### goTurn

数据集人物旋转

| 名称  | 说明                     | 类型   | 是否必须 | 示例 |
| ----- | ------------------------ | ------ | -------- | ---- |
| angle | 左右旋转的角度（弧度制） | number | 是       | 0.5  |
| time  | 过渡时间（单位毫秒）     | number | 否       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 数据集人物旋转
 * @method goTurn
 * @param {number} angle 左右旋转的角度（弧度制），大于0时逆时针转动，小于0时顺时针转动。
 * @param {number} time 过渡时间，移到angle角度所需的时间。默认为0，这时需要手动调用moveUpdate方法更新角度。大于0时会自动更新人物角度实现过渡动画。旋转过程中再次调用会立即实行新的过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.goTurn(0.5);
```

### goFrontBack

数据集人物前后移动
移动距离的单位和场景保持一致，例如场景单位是“米”，那么一个单位代表一米。场景单位和第一个加载的数据集单位保持一致，可以通过实例化 Engine.Viewer 的 getSceneUnit()接口获取。

| 名称 | 说明                 | 类型   | 是否必须 | 示例 |
| ---- | -------------------- | ------ | -------- | ---- |
| step | 前后移动的距离       | number | 是       | 0.5  |
| time | 过渡时间（单位毫秒） | number | 否       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 数据集人物前后移动
 * @method goFrontBack
 * @param {number} step 前后移动的距离，大于0时向前移动，小于0时向后移动。
 * @param {number} time 过渡时间（单位毫秒），移到step距离所需的时间。默认为0，这时需要手动调用moveUpdate方法更新位置。大于0时会自动更新人物位置实现过渡动画。移动过程中再次调用会立即实行新的过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.goFrontBack(0.5);
```

### goRightLeft

数据集人物左右移动
移动距离的单位和场景保持一致，例如场景单位是“米”，那么一个单位代表一米。场景单位和第一个加载的数据集单位保持一致，可以通过实例化 Engine.Viewer 的 getSceneUnit()接口获取。

| 名称 | 说明                 | 类型   | 是否必须 | 示例 |
| ---- | -------------------- | ------ | -------- | ---- |
| step | 前后移动的距离       | number | 是       | 0.5  |
| time | 过渡时间（单位毫秒） | number | 否       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 数据集人物左右移动
 * @method goRightLeft
 * @param {number} step 左右移动的距离，大于0时向右移动，小于0时向左移动。
 * @param {number} time 过渡时间（单位毫秒），移到step距离所需的时间。默认为0，这时需要手动调用moveUpdate方法更新位置。大于0时会自动更新人物位置实现过渡动画。移动过程中再次调用会立即实行新的过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.goRightLeft(0.5);
```

### goUpDown

数据集人物上下移动。移动距离的单位和场景保持一致，例如场景单位是“米”，那么一个单位代表一米。场景单位和第一个加载的数据集单位保持一致，可以通过实例化 Engine.Viewer 的 getSceneUnit()接口获取。

| 名称 | 说明                 | 类型   | 是否必须 | 示例 |
| ---- | -------------------- | ------ | -------- | ---- |
| step | 上下移动的距离       | number | 是       | 0.5  |
| time | 过渡时间（单位毫秒） | number | 否       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 数据集人物上下移动
 * @method goUpDown
 * @param {number} step 上下移动的距离，大于0时向上移动，小于0时向下移动。
 * @param {number} time 过渡时间（单位毫秒），移到step距离所需的时间。默认为0，这时需要手动调用moveUpdate方法更新位置。大于0时会自动更新人物位置实现过渡动画。移动过程中再次调用会立即实行新的过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.goUpDown(0.5);
```

### goto

数据集人物上下左右前后移动和旋转。移动距离的单位和场景保持一致，例如场景单位是“米”，那么一个单位代表一米。场景单位和第一个加载的数据集单位保持一致，可以通过实例化 Engine.Viewer 的 getSceneUnit()接口获取。

| 名称    | 说明                   | 类型   | 是否必须 | 示例                |
| ------- | ---------------------- | ------ | -------- | ------------------- |
| steps   | 每个方向上的移动距离   | object | 是       | { x:1,y:1,z:0,w:0 } |
| steps.x | 上下移动的距离，默认 0 | number | 否       | 0.5                 |
| steps.y | 上下移动的距离，默认 0 | number | 否       | 0.5                 |
| steps.z | 上下移动的距离，默认 0 | number | 否       | 0.5                 |
| steps.w | 左右旋转的角度，默认 0 | number | 否       | 0.5                 |
| time    | 过渡时间（单位毫秒）   | number | 否       | 1000                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         |      |      |

调用方式：

```javascript
/**
 * 数据集人物上下左右前后移动和旋转
 * @method goto
 * @param {object} steps 每个方向上的移动距离
 * @param {number} steps.x 前后移动的距离，大于0时向前移动，小于0时向后移动。
 * @param {number} steps.y 左右移动的距离，大于0时向右移动，小于0时向左移动。
 * @param {number} steps.z 上下移动的距离，大于0时向上移动，小于0时向下移动。
 * @param {number} steps.w 左右旋转的角度（弧度制），大于0时逆时针转动，小于0时顺时针转动。
 * @param {number} time 过渡时间（单位毫秒），移到step距离所需的时间。默认为0，这时需要手动调用moveUpdate方法更新位置。大于0时会自动更新人物位置实现过渡动画。移动过程中再次调用会立即实行新的过渡。
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.goto({
	x: 1,
	y: 1,
	z: 0,
	w: 0,
});
```

### moveUpdate

更新数据集人物位置

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 更新数据集人物位置（每次调用移动、旋转接口之后需要调用）
 * @method moveUpdate
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.moveUpdate();
```

## 其他方法

### destroy

销毁

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 销毁
 * @method destroy
 * @return {void}
 * */
var skeletal = new Engine.Plugins.Animation.SkeletalAnimation(config);
skeletal.destroy();
```


# 电子围栏效果配置类

位于：Engine.Plugins.WallEffectConfig

## 实例化

```javascript
var config = new Engine.Plugins.WallEffectConfig();
```

## 属性

### stretch

```javascript
/**
 * 是否对图像进行拉伸。为true时按照围墙大小对图片进行拉伸，填充整个围墙。否则保留图像长宽比，沿水平方向时，对图片高度进行适配；沿垂直方向时，对图片长度进行适配。默认为false
 * @property {Boolean}  stretch
 */
```

### repeat

```javascript
/**
 * 是否对图像进行重复。沿路径水平方向时，对图片高度进行适配，水平方向重复图像；沿垂直方向时，对图片长度进行适配，竖直方向重复图片。默认为true
 * @property {Boolean}  repeat
 */
```

### color

```javascript
/**
 * 颜色
 * @property {Engine.Color}  color
 */
```

### blendingRatio

```javascript
/**
 * 颜色的融合程度，范围为[0, 1]，默认为0，代表材质的颜色不参与融合。
 * @property {Number}
 */
```

### direction

```javascript
/**
 * 电子围墙效果的动画方向
 * @property {Object}  direction
 * @property {String}  direction.type 枚举值为"Vertical"、"Horizontal",前者表示沿着path路径方向,后者表示沿着竖直方向
 * @property {Boolean}  direction.reverse 默认为false,表示沿着路径正方向或竖直向上
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

### duration

```javascript
/**
 * 动画循环时间,单位为毫秒
 * @property {Number} duration
 */
```

### height

```javascript
/**
 * 高度,单位与场景设置单位一致
 * @property {Number}  height
 */
```

### material

```javascript
/**
 * 材质对象
 * @property {Plugins.Material}  material
 */
```

### path

```javascript
/**
 * 路径
 * @property {Array}  path
 */
```

# 电子围栏效果类

位于：Engine.Plugins.WallEffect

## 实例化

```javascript
let path = [
    [
        1000,
        2000,
        0
    ],
    [
        3000,
        4000,
        0
    ],
    [
        5000,
        6000,
        0
    ]
];
let materialConfig = new Engine.Plugins.MaterialConfig();
materialConfig.src = "./img/围栏@3x.png";
materialConfig.viewer = viewer3D;
materialConfig.callback = function (texture, mat) {
    // 构造电子围墙效果配置项
    let wallEffectConfig = new Engine.Plugins.WallEffectConfig();
    // 配置Viewer对象、方向、持续时间、路径、高度
    wallEffectConfig.viewer = viewer3D;
    wallEffectConfig.direction = {
        type: "Vertical", // 运动方式为沿着路径的切线方向
        reverse: false, // 运动方向默认为逆时针
    };
    wallEffectConfig.material = mat;
    wallEffectConfig.duration = 2000;
    wallEffectConfig.blendingRatio = 1;
    wallEffectConfig.height = 6000;
    wallEffectConfig.stretch = true;
    wallEffectConfig.path = path;
    // 电子围墙颜色
    wallEffectConfig.color = new Engine.Color(33, 167, 229, 0.6);
    // 构造电子围墙扫描效果对象
    wallEffect = new Engine.Plugins.WallEffect(wallEffectConfig);
};
let material = new Engine.Plugins.Material(materialConfig);
```

## 属性

## 方法

### destroy

销毁电子围墙效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 销毁电子围墙效果对象
 * @function destroy
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.destroy();
```

### update

更新参数配置

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 更新参数配置
 * @function update
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.update();
```

### hide

隐藏电子围墙效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏电子围墙效果对象
 * @function hide
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.hide();
```

### show

显示电子围墙效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示电子围墙效果对象
 * @function show
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.show();
```

### setStretch

是否对图像进行拉伸

| 名称      | 说明                                 | 类型    | 是否必须 | 示例 |
| --------- | ------------------------------------ | ------- | -------- | ---- |
| isEnabled | 是否对图像进行拉伸以适应电子围墙大小 | Boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 是否对图像进行拉伸
 * @function setStretch
 * @param {Boolean} isEnabled 是否对图像进行拉伸以适应电子围墙大小。
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setStretch(true);
```

### setRepeat

是否对图像进行重复

| 名称      | 说明               | 类型    | 是否必须 | 示例 |
| --------- | ------------------ | ------- | -------- | ---- |
| isEnabled | 是否对图像进行重复 | Boolean | 是       | true |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 是否对图像进行重复
 * @function setRepeat
 * @param {Boolean} isEnabled 是否对图像进行重复。
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setRepeat(true);
```

### getColor

获取电子围墙效果的颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 颜色       | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取电子围墙效果的颜色
 * @function  getColor
 * @return {Color} 颜色
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getColor();
```

### setColor

设置电子围墙效果颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果颜色
 * @function setColor
 * @param {Engine.Color} color 颜色
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setColor(new Engine.Color("#00ff00"));
```

### getBlendingRatio

获取电子围墙效果的颜色融合程度

| 返回值说明                                  | 类型        | 示例 |
| ------------------------------------------- | ----------- | ---- |
| 电子围墙效果的颜色融合程度，取值范围为[0,1] | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取电子围墙效果的颜色融合程度
 * @function  getBlendingRatio
 * @return {Number} 波纹系数
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getBlendingRatio();
```

### setBlendingRatio

设置电子围墙效果的颜色融合程度

| 名称          | 说明                       | 类型        | 是否必须 | 示例 |
| ------------- | -------------------------- | ----------- | -------- | ---- |
| blendingRatio | 电子围墙效果的颜色融合程度 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的颜色融合程度
 * @function setBlendingRatio
 * @param {Number} blendingRatio 电子围墙效果的颜色融合程度
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setBlendingRatio(0.5);
```

### getDirection

获取电子围墙效果的动画方向

| 返回值说明             | 类型        | 示例                               |
| ---------------------- | ----------- | ---------------------------------- |
| 电子围墙效果的动画方向 | 对象 Object | {type: "Vertical",reverse: false } |

调用方式：

```javascript
/**
 * 获取电子围墙效果的动画方向
 * @function  getDirection
 * @return {Number} 动画方向
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getDirection();
```

### setDirection

设置电子围墙效果的动画方向

| 名称              | 说明                   | 类型    | 是否必须 | 示例                               |
| ----------------- | ---------------------- | ------- | -------- | ---------------------------------- |
| direction         | 电子围墙效果的动画方向 | Object  | 是       | {type: "Vertical",reverse: false } |
| direction.type    | 类型                   | String  | 是       | "Horizontal"                       |
| direction.reverse | 反向                   | Boolean | 是       | false                              |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的动画方向
 * @function setDirection
 * @param {Object} direction 电子围墙效果的动画方向
 * @param {String} direction.type 枚举值为"Horizontal"、"Vertical"，前者表示沿着path路径方向，后者表示沿着竖直方向
 * @param {Boolean} direction.reverse 默认为false，表示沿着路径正方向或竖直向上
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setDirection({
    type: "Vertical",
    reverse: false,
});
```

### getDuration

获取电子围墙效果的动画循环时间

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 电子围墙效果的动画循环时间，单位为毫秒 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取电子围墙效果的动画循环时间
 * @function  getDuration
 * @return {Number} 电子围墙效果的动画循环时间，单位为毫秒
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getDuration();
```

### setDuration

设置电子围墙效果的动画循环时间

| 名称     | 说明                       | 类型        | 是否必须 | 示例 |
| -------- | -------------------------- | ----------- | -------- | ---- |
| duration | 电子围墙效果的动画循环时间 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的动画循环时间
 * @function setDuration
 * @param {Number} duration 电子围墙效果的动画循环时间，单位为毫秒
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setDuration(5);
```

### getHeight

获取电子围墙效果的高度

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 电子围墙的高度，单位与场景设置单位一致 | 数值 Number | 5    |

调用方式：

```javascript
/**
 * 获取电子围墙效果的高度
 * @function  getHeight
 * @return {Number} 电子围墙的高度，单位与场景设置单位一致
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getHeight();
```

### setHeight

设置电子围墙效果的高度

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| height | 电子围墙效果的高度 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的高度
 * @function setHeight
 * @param {Number} height 电子围墙效果的高度
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setHeight(5);
```

### getMaterial

获取电子围墙效果的材质对象

| 返回值说明         | 类型                   | 示例 |
| ------------------ | ---------------------- | ---- |
| 电子围墙效果的材质 | Engine.Plugins.Material |      |

调用方式：

```javascript
/**
 * 获取电子围墙效果的材质对象
 * @function  getMaterial
 * @return {Plugins.Material} 电子围墙效果的材质
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getMaterial();
```

### setMaterial

设置电子围墙效果的材质对象

| 名称     | 说明                   | 类型             | 是否必须 | 示例                   |
| -------- | ---------------------- | ---------------- | -------- | ---------------------- |
| material | 电子围墙效果的材质对象 | Plugins.Material | 是       | Engine.Plugins.Material |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的材质对象
 * @function setMaterial
 * @param {Plugins.Material} material 电子围墙效果的材质对象
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setMaterial(new Engine.Plugins.Material());
```

### getPath

获取电子围墙效果的路径

| 返回值说明         | 类型  | 示例                          |
| ------------------ | ----- | ----------------------------- |
| 电子围墙效果的路径 | Array | [{x:1,y:1,z:1},{x:2,y:1,z:1}] |

调用方式：

```javascript
/**
 * 获取电子围墙效果的路径
 * @function  getPath
 * @return {Array} 电子围墙效果的路径
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.getPath();
```

### setPath

设置电子围墙效果的路径

| 名称 | 说明               | 类型  | 是否必须 | 示例                                             |
| ---- | ------------------ | ----- | -------- | ------------------------------------------------ |
| path | 电子围墙效果的路径 | Array | 是       | [{x:1,y:1,z:1},{x:2,y:1,z:1}]或[[1,1,1],[2,1,1]] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置电子围墙效果的路径
 * @function setPath
 * @param {Array} path 电子围墙效果的路径
 * @return {void}
 */
var wall = new Engine.Plugins.WallEffect(config);
wall.setPath([
    {
        x: 1,
        y: 1,
        z: 1,
    },
    {
        x: 2,
        y: 1,
        z: 1,
    },
]);
```


# 扇形扫描配置类

位于：Engine.Plugins.FanScanEffectConfig

## 实例化

```javascript
var config = new Engine.Plugins.FanScanEffectConfig();
```

## 属性

### duration

```javascript
/**
 * 扇形扫描效果的持续时间，单位为毫秒。默认1000
 * @property {Number}
 */
```

### color

```javascript
/**
 * 扇形扫描效果颜色，默认#21a7e5
 * @property {Engine.Color}
 */
```

### backgroundColor

```javascript
/**
 * 扇形扫描背景颜色，默认#000000,0.4
 * @property {Engine.Color}
 */
```

### originPosition

```javascript
/**
 * 扇形扫描效果的中心点坐标，默认{x:0,y:0,z:0}
 * @property {Object}
 */
```

### radius

```javascript
/**
 * 扇形扫描效果的半径，单位与场景设置单位一致，默认10000
 * @property {Number}
 */
```

### fanAngle

```javascript
/**
 * 扇形扫描效果的扇形角度,弧度制，默认Math.PI / 4
 * @property {Number}
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Engine.Viewer}
 */
```

# 扇形扫描效果类

位于：Engine.Plugins.FanScanEffect

## 实例化

```javascript
  // 构造扇形扫描效果配置项
let fanScanEffectConfig = new Engine.Plugins.FanScanEffectConfig();
// 配置Viewer对象、背景颜色、扫描颜色、持续时间、扇形角度、位置、扫描半径等参数
fanScanEffectConfig.viewer = viewer3D;
fanScanEffectConfig.backgroundColor = new Engine.Color(0, 0, 0, 0.05);
fanScanEffectConfig.color = new Engine.Color(0, 0, 255, 0.8);
fanScanEffectConfig.duration = 2000;
fanScanEffectConfig.fanAngle = Math.PI / 2;
fanScanEffectConfig.originPosition = {
    x: 4000,
    y: 4000,
    z: 2000
};
fanScanEffectConfig.radius = 10000;
// 构造扇形扫描效果对象
let fanScanEffect = new Engine.Plugins.FanScanEffect(fanScanEffectConfig);
```

## 属性

## 方法

### destroy

销毁扇形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 销毁扇形扫描效果对象
 * @function destroy
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.destroy();
```

### update

更新参数配置

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 更新参数配置
 * @function update
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.update();
```

### hide

隐藏扇形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏扇形扫描效果对象
 * @function hide
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.hide();
```

### show

显示扇形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示扇形扫描效果对象
 * @function show
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.show();
```

### getColor

获取扇形扫描效果的颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 颜色       | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取扇形扫描效果的颜色
 * @function  getColor
 * @return {Color} 颜色
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getColor();
```

### setColor

设置扇形扫描效果颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置扇形扫描效果颜色
 * @function setColor
 * @param {Engine.Color} color 颜色
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setColor(new Engine.Color("#00ff00"));
```

### setBackgroundColor

设置扇形扫描效果背景颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置扇形扫描效果背景颜色
 * @function setBackgroundColor
 * @param {Engine.Color} color 颜色
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setBackgroundColor(new Engine.Color("#00ff00"));
```

### getBackgroundColor

获取扇形扫描效果的背景颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 颜色       | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取扇形扫描效果的背景颜色
 * @function  getBackgroundColor
 * @return {Color} 颜色
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getBackgroundColor();
```

### getDuration

获取扇形扫描效果的动画循环时间

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 扇形扫描效果的动画循环时间，单位为毫秒 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取扇形扫描效果的动画循环时间
 * @function  getDuration
 * @return {Number} 扇形扫描效果的动画循环时间，单位为毫秒
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getDuration();
```

### setDuration

设置扇形扫描效果的动画循环时间

| 名称     | 说明                       | 类型        | 是否必须 | 示例 |
| -------- | -------------------------- | ----------- | -------- | ---- |
| duration | 扇形扫描效果的动画循环时间 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置扇形扫描效果的动画循环时间
 * @function setDuration
 * @param {Number} duration 扇形扫描效果的动画循环时间，单位为毫秒
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setDuration(5);
```

### getFanAngle

获取扇形扫描效果的扇形角度

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 扇形角度 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取扇形扫描效果的扇形角度
 * @function  getFanAngle
 * @return {Number} 扇形角度
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getFanAngle();
```

### setFanAngle

设置扇形扫描效果的扇形角度

| 名称     | 说明              | 类型        | 是否必须 | 示例 |
| -------- |-----------------| ----------- | -------- | ---- |
| fanAngle | 扇形扫描效果的扇形角度，弧度制 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置扇形扫描效果的扇形角度
 * @function setFanAngle
 * @param {Number} fanAngle 扇形扫描效果的扇形角度
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setFanAngle(Math.PI / 2);
```

### getOriginPosition

获取环状扫描效果的中心点坐标

| 返回值说明                           | 类型        | 示例 |
| ------------------------------------ |-----------| ---- |
| 环状扫描效果的中心点坐标 | 对象 Object | {x:1,y:2,z:3}    |

调用方式：

```javascript
/**
 * 获取环状扫描效果的中心点坐标
 * @function  getOriginPosition
 * @return {Object} 中心点坐标
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getOriginPosition();
```

### setOriginPosition

设置环状扫描效果的中心点坐标

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| position | 中心点坐标  | 对象 object   | 是 | {x:1,y:2,z:3}  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环状扫描效果的中心点坐标
 * @function setOriginPosition
 * @param {object} position 中心点坐标
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setOriginPosition({
    x: 1,
    y: 2,
    z: 3
});
```

### getRadius

获取环状扫描效果的半径

| 返回值说明                           | 类型        | 示例 |
| ------------------------------------ | ----------- | ---- |
| 环状扫描效果的半径 | 数值 Number | 5    |

调用方式：

```javascript
/**
 * 获取环状扫描效果的半径
 * @function  getRadius
 * @return {Number} 环状扫描效果的半径
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.getRadius();
```

### setRadius

设置环状扫描效果的半径

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| radius | 半径 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环状扫描效果的半径
 * @function setRadius
 * @param {Number} radius 半径
 * @return {void}
 */
var fanScanEffect = new Engine.Plugins.FanScanEffect(config);
fanScanEffect.setRadius(5);
```


# 环形扫描配置类

位于：Engine.Plugins.RingScanEffectConfig

## 实例化

```javascript
var config = new Engine.Plugins.RingScanEffectConfig();
```

## 属性

### duration

```javascript
/**
 * 环形扫描效果的持续时间，单位为毫秒。默认1000
 * @property {Number}
 */
```

### color

```javascript
/**
 * 环形扫描效果颜色，默认#21a7e5
 * @property {Engine.Color}
 */
```

### originPosition

```javascript
/**
 * 环形扫描效果的中心点坐标，默认{x:0,y:0,z:0}
 * @property {Object}
 */
```

### radius

```javascript
/**
 * 环形扫描效果的半径，单位与场景设置单位一致，默认5000
 * @property {Number}
 */
```

### progressive

```javascript
/**
 * 环形扫描效果的颜色衰减力度，数值越大，衰减越快。值域[0,+∞）
 * @property {Number}
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Engine.Viewer}
 */
```

# 环形扫描效果类

位于：Engine.Plugins.RingScanEffect

## 实例化

```javascript
      let ringScanEffectConfig = new Engine.Plugins.RingScanEffectConfig();
// 配置Viewer对象、颜色、持续时间、位置、半径、衰减力度等参数
ringScanEffectConfig.viewer = viewer3D;
ringScanEffectConfig.color = new Engine.Color(0, 0, 255, 1);
ringScanEffectConfig.duration = 5000;
ringScanEffectConfig.originPosition = {
    x: -4000,
    y: -4000,
    z: 2000
};
ringScanEffectConfig.radius = 20000;
ringScanEffectConfig.progressive = 0.5;
// 构造环形扫描效果对象
let ringScanEffect = new Engine.Plugins.RingScanEffect(ringScanEffectConfig);
```

## 属性

## 方法

### destroy

销毁环形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 销毁环形扫描效果对象
 * @function destroy
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.destroy();
```

### update

更新参数配置

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 更新参数配置
 * @function update
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.update();
```

### hide

隐藏环形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏环形扫描效果对象
 * @function hide
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.hide();
```

### show

显示环形扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示环形扫描效果对象
 * @function show
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.show();
```

### getColor

获取环形扫描效果的颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 颜色       | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取环形扫描效果的颜色
 * @function  getColor
 * @return {Color} 颜色
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.getColor();
```

### setColor

设置环形扫描效果颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环形扫描效果颜色
 * @function setColor
 * @param {Engine.Color} color 颜色
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setColor(new Engine.Color("#00ff00"));
```

### getDuration

获取环形扫描效果的动画循环时间

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 环形扫描效果的动画循环时间，单位为毫秒 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取环形扫描效果的动画循环时间
 * @function  getDuration
 * @return {Number} 环形扫描效果的动画循环时间，单位为毫秒
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.getDuration();
```

### setDuration

设置环形扫描效果的动画循环时间

| 名称     | 说明                       | 类型        | 是否必须 | 示例 |
| -------- | -------------------------- | ----------- | -------- | ---- |
| duration | 环形扫描效果的动画循环时间 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环形扫描效果的动画循环时间
 * @function setDuration
 * @param {Number} duration 环形扫描效果的动画循环时间，单位为毫秒
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setDuration(5);
```

### getProgressive

获取环状扫描效果的颜色衰减力度

| 返回值说明                           | 类型        | 示例 |
| ------------------------------------ | ----------- | ---- |
| 环状扫描效果的颜色衰减力度 | 数值 Number | 5    |

调用方式：

```javascript
/**
 * 获取环形扫描效果的颜色衰减力度
 * @function  getProgressive
 * @return {Number} 环形扫描效果的颜色衰减力度，单位与场景设置单位一致
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.getProgressive();
```

### setProgressive

设置环形扫描效果的颜色衰减力度

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| progressive | 数值越大，衰减越快。值域[0,+∞） | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环形扫描效果的高度
 * @function setProgressive
 * @param {Number} progressive 颜色衰减力度
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setProgressive(5);
```

### getOriginPosition

获取环状扫描效果的中心点坐标

| 返回值说明                           | 类型        | 示例 |
| ------------------------------------ |-----------| ---- |
| 环状扫描效果的中心点坐标 | 对象 Object | {x:1,y:2,z:3}    |

调用方式：

```javascript
/**
 * 获取环状扫描效果的中心点坐标
 * @function  getOriginPosition
 * @return {Object} 中心点坐标
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.getOriginPosition();
```

### setOriginPosition

设置环状扫描效果的中心点坐标

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| position | 中心点坐标  | 对象 object   | 是 | {x:1,y:2,z:3}  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环状扫描效果的中心点坐标
 * @function setOriginPosition
 * @param {object} position 中心点坐标
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setOriginPosition({
    x: 1,
    y: 2,
    z: 3
});
```

### getRadius

获取环状扫描效果的半径

| 返回值说明                           | 类型        | 示例 |
| ------------------------------------ | ----------- | ---- |
| 环状扫描效果的半径 | 数值 Number | 5    |

调用方式：

```javascript
/**
 * 获取环状扫描效果的半径
 * @function  getRadius
 * @return {Number} 环状扫描效果的半径
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.getRadius();
```

### setRadius

设置环状扫描效果的半径

| 名称   | 说明               | 类型        | 是否必须 | 示例 |
| ------ | ------------------ | ----------- | -------- | ---- |
| radius | 半径 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环状扫描效果的半径
 * @function setRadius
 * @param {Number} radius 半径
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setRadius(5);
```

### restoreHeightRange

恢复环状扫描效果的高度区间

| 返回值说明 | 类型  | 示例                          |
|-------| ----- | ----------------------------- |
| 无     |  |  |

调用方式：

```javascript
/**
 * 恢复环状扫描效果的高度区间
 * @function  restoreHeightRange
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.restoreHeightRange();
```

### setHeightRange

设置环状扫描效果的高度区间

| 名称 | 说明               | 类型  | 是否必须 | 示例       |
| ---- | ------------------ | ----- | -------- |----------|
| range | 高度区间 | Array | 是       | [0,1000] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置环状扫描效果的高度区间
 * @function setHeightRange
 * @param {Array} range 高度区间
 * @return {void}
 */
var ringScanEffect = new Engine.Plugins.RingScanEffect(config);
ringScanEffect.setHeightRange([
    0,
    1000
]);
```


# 平面扫描配置类

位于：Engine.Plugins.PlaneScanEffectConfig

## 实例化

```javascript
var config = new Engine.Plugins.PlaneScanEffectConfig();
```

## 属性

### duration

```javascript
/**
 * 平面扫描效果的持续时间，单位为毫秒。默认1000
 * @property {Number}
 */
```

### blendingRatio

```javascript
/**
 * 颜色的融合程度，范围为[0, 1]，默认为0，代表材质的颜色不参与融合。
 * @property {Number}
 */
```

### direction

```javascript
/**
 * 平面扫描效果的动画方向
 * @property {Object}  direction
 * @property {Nymber}  direction.x x方向分量，默认0，
 * @property {Nymber}  direction.y y方向分量，默认1
 */
```

### color

```javascript
/**
 * 平面扫描效果颜色，默认#21a7e5
 * @property {Engine.Color}
 */
```

### material

```javascript
/**
 * 材质对象
 * @property {Plugins.Material}  material
 */
```

### boundary

```javascript
/**
 * 边界点,例如[[0,0,0],[1,1,1]]或[{x:0,y:0,z:0},{x:1,y:1,z:1}]
 * @property {Array}  boundary
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Engine.Viewer}
 */
```

# 平面扫描效果类

位于：Engine.Plugins.PlaneScanEffect

## 实例化

```javascript
      let planeScanEffectConfig = new Engine.Plugins.PlaneScanEffectConfig();
// 配置Viewer对象、颜色、持续时间、位置、半径、衰减力度等参数
planeScanEffectConfig.viewer = viewer3D;
planeScanEffectConfig.color = new Engine.Color(0, 0, 255, 1);
planeScanEffectConfig.duration = 5000;
planeScanEffectConfig.blendingRatio = 1;
planeScanEffectConfig.direction = {
    x: 0.5,
    y: 0.5
};

// 构造平面扫描效果对象
let planeScanEffect = new Engine.Plugins.PlaneScanEffect(planeScanEffectConfig);
```

## 属性

## 方法

### destroy

销毁平面扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 销毁平面扫描效果对象
 * @function destroy
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.destroy();
```

### update

更新参数配置

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 更新参数配置
 * @function update
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.update();
```

### hide

隐藏平面扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏平面扫描效果对象
 * @function hide
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.hide();
```

### show

显示平面扫描效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示平面扫描效果对象
 * @function show
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.show();
```

### getColor

获取平面扫描效果的颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 颜色       | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取平面扫描效果的颜色
 * @function  getColor
 * @return {Color} 颜色
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getColor();
```

### setColor

设置平面扫描效果颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果颜色
 * @function setColor
 * @param {Engine.Color} color 颜色
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setColor(new Engine.Color("#00ff00"));
```

### getBlendingRatio

获取平面扫描效果的颜色融合程度

| 返回值说明                                  | 类型        | 示例 |
| ------------------------------------------- | ----------- | ---- |
| 平面扫描效果的颜色融合程度，取值范围为[0,1] | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取平面扫描效果的颜色融合程度
 * @function  getBlendingRatio
 * @return {Number} 波纹系数
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getBlendingRatio();
```

### setBlendingRatio

设置平面扫描效果的颜色融合程度

| 名称          | 说明                       | 类型        | 是否必须 | 示例 |
| ------------- | -------------------------- | ----------- | -------- | ---- |
| blendingRatio | 平面扫描效果的颜色融合程度 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果的颜色融合程度
 * @function setBlendingRatio
 * @param {Number} blendingRatio 平面扫描效果的颜色融合程度
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setBlendingRatio(0.5);
```

### getDuration

获取平面扫描效果的动画循环时间

| 返回值说明                             | 类型        | 示例 |
| -------------------------------------- | ----------- | ---- |
| 平面扫描效果的动画循环时间，单位为毫秒 | 数值 Number | 0.5  |

调用方式：

```javascript
/**
 * 获取平面扫描效果的动画循环时间
 * @function  getDuration
 * @return {Number} 平面扫描效果的动画循环时间，单位为毫秒
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getDuration();
```

### setDuration

设置平面扫描效果的动画循环时间

| 名称     | 说明                       | 类型        | 是否必须 | 示例 |
| -------- | -------------------------- | ----------- | -------- | ---- |
| duration | 平面扫描效果的动画循环时间 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果的动画循环时间
 * @function setDuration
 * @param {Number} duration 平面扫描效果的动画循环时间，单位为毫秒
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setDuration(5);
```

### getDirection

获取平面扫描效果的动画方向

| 返回值说明             | 类型        | 示例         |
| ---------------------- | ----------- |------------|
| 平面扫描效果的动画方向 | 对象 Object | {x:1,y:1 } |

调用方式：

```javascript
/**
 * 获取平面扫描效果的动画方向
 * @function  getDirection
 * @return {Object} 动画方向
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getDirection();
```

### setDirection

设置平面扫描效果的动画方向

| 名称          | 说明         | 类型     | 是否必须 | 示例                                 |
|-------------|------------|--------| -------- |------------------------------------|
| direction   | 平面扫描效果的动画方向 | Object | 是       | {x: 0, y: 1} |
| direction.x | x方向分量，， | Number | 是       | 0.5                                |
| direction.y | y方向分量，  | Number | 是       | 0.5                                |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果的动画方向
 * @function setDirection
 * @param {Object} direction 平面扫描效果的动画方向
 * @param {Number} direction.x 枚举值为"Horizontal"、"Vertical"，前者表示沿着path路径方向，后者表示沿着竖直方向
 * @param {Number} direction.y 默认为false，表示沿着路径正方向或竖直向上
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setDirection({
    x: 0.5,
    y: 0.5,
});
```

### getMaterial

获取平面扫描效果的材质对象

| 返回值说明         | 类型                   | 示例 |
| ------------------ | ---------------------- | ---- |
| 平面扫描效果的材质 | Engine.Plugins.Material |      |

调用方式：

```javascript
/**
 * 获取平面扫描效果的材质对象
 * @function  getMaterial
 * @return {Plugins.Material} 平面扫描效果的材质
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getMaterial();
```

### setMaterial

设置平面扫描效果的材质对象

| 名称     | 说明                   | 类型             | 是否必须 | 示例                   |
| -------- | ---------------------- | ---------------- | -------- | ---------------------- |
| material | 平面扫描效果的材质对象 | Plugins.Material | 是       | Engine.Plugins.Material |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果的材质对象
 * @function setMaterial
 * @param {Plugins.Material} material 平面扫描效果的材质对象
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setMaterial(new Engine.Plugins.Material());
```

### getBoundary

获取平面扫描效果的路径

| 返回值说明         | 类型  | 示例                          |
| ------------------ | ----- | ----------------------------- |
| 平面扫描效果的路径 | Array | [{x:1,y:1,z:1},{x:2,y:1,z:1}] |

调用方式：

```javascript
/**
 * 获取平面扫描效果的路径
 * @function  getPath
 * @return {Array} 平面扫描效果的路径
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.getBoundary();
```

### setBoundary

设置平面扫描效果的边界，平面高度为第一个元素的z值。

| 名称 | 说明        | 类型  | 是否必须 | 示例                                             |
| ---- |-----------| ----- | -------- | ------------------------------------------------ |
| path | 平面扫描效果的边界 | Array | 是       | [{x:1,y:1,z:1},{x:2,y:1,z:1}]或[[1,1,1],[2,1,1]] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置平面扫描效果的路径
 * @function setPath
 * @param {Array} path 平面扫描效果的路径
 * @return {void}
 */
var planeScanEffect = new Engine.Plugins.PlaneScanEffect(config);
planeScanEffect.setBoundary([
    {
        x: 1,
        y: 1,
        z: 1,
    },
    {
        x: 2,
        y: 1,
        z: 1,
    },
]);
```


# 材质配置类

位于：Engine.Plugins.MaterialConfig

## 实例化

```javascript
var config = new Engine.Plugins.MaterialConfig();
```

## 属性

### id

```javascript
/**
 * 材质对象ID
 * @var {String} MaterialConfig.id
 */
```

### offset

```javascript
/**
 * 贴图u、v方向偏移值
 * @var {Array} MaterialConfig.offset
 */
```

### rotation

```javascript
/**
 * 贴图旋转角度
 * @var {Number} MaterialConfig.rotation
 */
```

### scale

```javascript
/**
 * 贴图u、v方向缩放比例
 * @var {Array} MaterialConfig.scale
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

### src

```javascript
/**
 * 贴图路径
 * @var {String} MaterialConfig.src
 */
```

### canvas

```javascript
/**
 * HTML的Canvas对象
 * @var {Canvas} MaterialConfig.canvas
 */
```

### transparent

```javascript
/**
 * 是否支持透明贴图，默认为false
 * @var {Boolean} MaterialConfig.transparent
 */
```

### side

```javascript
/**
 *    0：单面正面，1：单面反面，2：双面，默认值为0
 * @var {Number} MaterialConfig.side
 */
```

### callback

```javascript
/**
 * 贴图加载完毕的回调函数
 * @var {Function} MaterialConfig.callback
 */
```

### reverse

```javascript
/**
 * 是否沿水平轴镜像翻转贴图，默认值为false
 * @var {Boolean} MaterialConfig.reverse
 */
```

# 材质类

位于：Engine.Plugins.Material

## 实例化

```javascript
let materialConfig = new Engine.Plugins.MaterialConfig();
materialConfig.src = "./***.png";
materialConfig.viewer = viewer3D;
materialConfig.callback = function (texture, mat) {};
let material = new Engine.Plugins.Material(materialConfig);
```

## 属性

## 方法

### enableTransparent

是否启用透明贴图

| 名称      | 说明             | 类型    | 是否必须 | 示例  |
| --------- | ---------------- | ------- | -------- | ----- |
| isEnabled | 是否启用透明贴图 | Boolean | 是       | false |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 是否启用透明贴图
 * @function enableTransparent
 * @param {Boolean} isEnabled 是否启用透明贴图
 * @return {void}
 */
material.enableTransparent(true);
```

### getId

获取材质对象 id

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明  | 类型   | 示例     |
| ----------- | ------ | -------- |
| 材质对象 id | String | "123abc" |

调用方式：

```javascript
/**
 * 获取材质对象id
 * @function getId
 * @returns {String} 材质对象id
 */

material.getId();
```

### getOffset

获取贴图 u、v 方向偏移值

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型  | 示例  |
| ---------- | ----- | ----- |
| 偏移值     | Array | [1,1] |

调用方式：

```javascript
/**
 * 获取贴图u、v方向偏移值
 * @function getOffset
 * @returns {Array} 贴图u、v方向偏移值
 */

material.getOffset();
```

### setOffset

设置贴图 u、v 方向偏移值

| 名称   | 说明   | 类型  | 是否必须 | 示例  |
| ------ | ------ | ----- | -------- | ----- |
| offset | 偏移值 | Array | 是       | [1,1] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置贴图u、v方向偏移值
 * @function setOffset
 * @param {Array} offset 贴图u、v方向偏移值
 * @return {void}
 */

material.setOffset([1, 1]);
```

### getRotation

获取贴图旋转角度

| 返回值说明   | 类型   | 示例 |
| ------------ | ------ | ---- |
| 贴图旋转角度 | Number | 0.5  |

调用方式：

```javascript
/**
 * 获取贴图旋转角度
 * @function getRotation
 * @returns {Number} 贴图旋转角度
 */

material.getRotation();
```

### setRotation

设置贴图旋转角度

| 名称     | 说明         | 类型   | 是否必须 | 示例 |
| -------- | ------------ | ------ | -------- | ---- |
| rotation | 贴图旋转角度 | Number | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置贴图旋转角度
 * @function setRotation
 * @param {Number} rotation 贴图旋转角度
 * @return {void}
 */

material.setRotation(0.5);
```

### getScale

获取贴图 u、v 方向缩放比例

| 返回值说明 | 类型  | 示例  |
| ---------- | ----- | ----- |
| 缩放比例   | Array | [1,1] |

调用方式：

```javascript
/**
 * 获取贴图u、v方向缩放比例
 * @function getScale
 * @returns {Array} 贴图u、v方向缩放比例
 */

material.getScale();
```

### setScale

设置贴图 u、v 方向缩放比例

| 名称  | 说明     | 类型  | 是否必须 | 示例  |
| ----- | -------- | ----- | -------- | ----- |
| scale | 缩放比例 | Array | 是       | [1,1] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置贴图u、v方向缩放比例
 * @function setScale
 * @param  {Array} scale 贴图u、v方向缩放比例
 * @return {void}
 */

material.setScale([1, 1]);
```

### getSrc

获取贴图路径

| 返回值说明 | 类型   | 示例           |
| ---------- | ------ | -------------- |
| 贴图路径   | String | "./\*\*\*.png" |

调用方式：

```javascript
/**
 * 获取贴图路径
 * @function getSrc
 * @returns {String} 贴图路径
 */

material.getSrc();
```

### setSrc

设置贴图路径

| 名称 | 说明     | 类型   | 是否必须 | 示例           |
| ---- | -------- | ------ | -------- | -------------- |
| src  | 贴图路径 | String | 是       | "./\*\*\*.png" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置贴图路径
 * @function setSrc
 * @param {String} src 贴图路径
 * @return {void}
 */

material.setSrc("./***.png");
```

### getCanvas

获取 Canvas 对象

| 返回值说明          | 类型   | 示例              |
| ------------------- | ------ | ----------------- |
| HTML 的 Canvas 对象 | Canvas | <canvas></canvas> |

调用方式：

```javascript
/**
 * 获取Canvas对象
 * @function getCanvas
 * @returns {Canvas} HTML的Canvas对象
 */

material.getCanvas();
```

### setCanvas

设置 Canvas 对象

| 名称   | 说明                | 类型   | 是否必须 | 示例              |
| ------ | ------------------- | ------ | -------- | ----------------- |
| canvas | HTML 的 Canvas 对象 | Canvas | 是       | <canvas></canvas> |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置Canvas对象
 * @function setCanvas
 * @param {Canvas} canvas HTML的Canvas对象
 * @return {void}
 */

material.setCanvas(<canvas></canvas>);
```

### reverse

沿水平轴镜像翻转贴图

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 沿水平轴镜像翻转贴图
 * @function reverse
 * @return {void}
 */

material.reverse();
```


# 火焰效果类

位于：Engine.Plugins.Fire

通过参数可以控制只生成烟雾，烟雾的浓度可以通过缩放比例设置

## 实例化

参数

| 名称                | 说明                                                                               | 类型        | 是否必须 | 示例          |
| ------------------- | ---------------------------------------------------------------------------------- | ----------- | -------- | ------------- |
| options             | 参数对象                                                                           | 对象 Object | 否       |               |
| options.position    | 火焰的插入点                                                                       | 对象 Object | 否       | {x:1,y:1,z:1} |
| options.scale       | 火焰效果整体的大小在原始基础上的缩放比例，默认为 1                                 | number      | 否       | 2             |
| options.fireScale   | 火焰效果中火焰部分的大小在原始基础上的缩放比例，默认为 1，浓度也可以通过改参数调整 | number      | 否       | 2             |
| options.smokeScale  | 火焰效果中烟雾部分的大小在原始基础上的缩放比例，默认为 1，浓度也可以通过改参数调整 | number      | 否       | 2             |
| options.enableFire  | 是否显示火焰部分，默认为 true                                                      | boolean     | 否       | {x:1,y:1,z:1} |
| options.enableSmoke | 是否显示烟雾部分，默认为 true                                                      | boolean     | 否       | {x:1,y:1,z:1} |

```javascript
/**
 * 火焰效果
 * @constructor Fire
 * @param {object} [options] 火焰效果的配置参数
 * @param {object} options.position 火焰效果位置，默认为{x:0,y:0,z:0}
 * @param {number} options.scale 火焰效果整体的大小在原始基础上的缩放比例，默认为1
 * @param {number} options.fireScale 火焰效果中火焰部分的大小在原始基础上的缩放比例，默认为1，浓度也可以通过改参数调整
 * @param {number} options.smokeScale 火焰效果中烟雾部分的大小在原始基础上的缩放比例，默认为1，浓度也可以通过改参数调整
 * @param {boolean} options.enableFire 是否显示火焰部分，默认为true
 * @param {boolean} options.enableSmoke 是否显示烟雾部分，默认为true
 * @return {void}
 */
let option = {
	position: {
		x: 0,
		y: 0,
		z: 0,
	},
	scale: 1,
	fireScale: 1,
	smokeScale: 1,
	enableFire: true,
	enableSmoke: true,
};
var fire = new Engine.Plugins.Fire(option);
viewer3D.addExternalObject("fire", fire);
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 火焰效果类实例化 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/fire`)" href="">去体验</a> |

## 属性

## 方法

### getPosition

获取火焰的插入点

| 返回值说明   | 类型        | 示例          |
| ------------ | ----------- | ------------- |
| 火焰的插入点 | 对象 Object | {x:1,y:1,z:1} |

调用方式：

```javascript
/**
 * 获取火焰的插入点
 * @function  getPosition
 * @return {Object} 火焰的插入点 例如{x:1,y:1,z:1}
 */
var fire = new Engine.Plugins.Fire();
var position = fire.getPosition();
```

### setPosition

设置火焰对象的插入点

| 名称     | 说明         | 类型        | 是否必须 | 示例          |
| -------- | ------------ | ----------- | -------- | ------------- |
| position | 火焰的插入点 | 对象 Object | 是       | {x:1,y:1,z:1} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰对象的插入点
 * @function  setPosition
 * @param {Object} position 火焰的插入点 例如{x:1,y:1,z:1}
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setPosition({ x: 1, y: 1, z: 1 });
```

### getScale

获取火焰对象的缩放比例

| 返回值说明         | 类型        | 示例 |
| ------------------ | ----------- | ---- |
| 火焰对象的缩放比例 | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取火焰对象的缩放比例
 * @function  getScale
 * @return {Number} 火焰对象的缩放比例
 */
var fire = new Engine.Plugins.Fire();
fire.getScale();
```

### setScale

设置火焰对象的缩放比例

| 名称  | 说明               | 类型        | 是否必须 | 示例 |
| ----- | ------------------ | ----------- | -------- | ---- |
| scale | 火焰对象的缩放比例 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰对象的缩放比例
 * @function setScale
 * @param {Number} scale 火焰对象的缩放比例
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setScale(4);
```

### setFireScale

单独设置火焰部分的缩放比例

| 名称  | 说明               | 类型        | 是否必须 | 示例 |
| ----- | ------------------ | ----------- | -------- | ---- |
| scale | 火焰部分的缩放比例 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 /**
 * 单独设置火焰部分的缩放比例
 * @function setFireScale
 * @param {float} scale 火焰部分的缩放比例，在原数值上乘当前数值
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setFireScale(4);
```

### setSmokeScale

单独设置烟雾部分的缩放比例

| 名称  | 说明               | 类型        | 是否必须 | 示例 |
| ----- | ------------------ | ----------- | -------- | ---- |
| scale | 烟雾部分的缩放比例 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 单独设置烟雾部分的缩放比例
 * @function setSmokeScale
 * @param {float} scale 烟雾部分的缩放比例，在原数值上乘当前数值
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setSmokeScale(4);
```

### setSpeed

设置火焰的运动速度

| 名称  | 说明                 | 类型        | 是否必须 | 示例 |
| ----- | -------------------- | ----------- | -------- | ---- |
| speed | 相对于默认速度的比例 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰对象的运动速度
 * @function setSpeed
 * @param {Number} scale 火焰对象的运动速度
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setSpeed(4);
```

### setDirection

设置火焰的运动方向

| 名称      | 说明     | 类型    | 是否必须 | 示例                       |
| --------- | -------- | ------- | -------- | -------------------------- |
| direction | 方向向量 | Vector3 | 是       | new THREE.Vector3(0, 0, 1) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰对象的方向
 * @function ParticleSystem.Fire.prototype.setDirection
 * @param {Vector3} direction 火焰对象的运动方向
 * @returns {Number}
 */
var fire = new Engine.Plugins.Fire();
fire.setDirection(new THREE.Vector3(0, 0, 1));
```

### setOptions

设置火焰效果的参数

| 名称                | 说明                                                                     | 类型        | 是否必须 | 示例          |
| ------------------- | ------------------------------------------------------------------------ | ----------- | -------- | ------------- |
| options             | 参数对象                                                                 | 对象 Object | 否       |               |
| options.position    | 火焰的插入点                                                             | 对象 Object | 否       | {x:1,y:1,z:1} |
| options.scale       | 火焰效果整体的大小在当前基础上的缩放比例                                 | number      | 否       | 2             |
| options.fireScale   | 火焰效果中火焰部分的大小在当前基础上的缩放比例，浓度也可以通过改参数调整 | number      | 否       | 2             |
| options.smokeScale  | 火焰效果中烟雾部分的大小在当前基础上的缩放比例，浓度也可以通过改参数调整 | number      | 否       | 2             |
| options.enableFire  | 是否显示火焰部分，默认为 true                                            | boolean     | 否       | false         |
| options.enableSmoke | 是否显示烟雾部分，默认为 true                                            | boolean     | 否       | false         |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰效果的参数
 * @function setOptions
 *  @param {object} [options] 火焰效果的配置参数
 * @param {object} options.position 火焰效果位置，默认为{x:0,y:0,z:0}
 * @param {number} options.scale 火焰效果整体的大小在原始基础上的缩放比例，默认为1
 * @param {number} options.fireScale 火焰效果中火焰部分的大小在原始基础上的缩放比例，默认为1，浓度也可以通过改参数调整
 * @param {number} options.smokeScale 火焰效果中烟雾部分的大小在原始基础上的缩放比例，默认为1，浓度也可以通过改参数调整
 * @param {boolean} options.enableFire 是否显示火焰部分，默认为true
 * @param {boolean} options.enableSmoke 是否显示烟雾部分，默认为true
 * @return {void}
 * */
let option = {
	position: {
		x: 0,
		y: 0,
		z: 0,
	},
	scale: 1,
	fireScale: 1,
	smokeScale: 1,
	enableFire: true,
	enableSmoke: true,
};
var fire = new Engine.Plugins.Fire();
fire.setOptions(option);
```

### getOptions

获取火焰效果的参数

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明                                        | 类型        | 示例          |
| ------------------------------------------------- | ----------- | ------------- |
| options 参数对象                                  | 对象 Object | {x:1,y:1,z:1} |
| options.position 火焰的插入点                     | 对象 Object | {x:1,y:1,z:1} |
| options.scale 火焰效果整体的大小的缩放比例，      | number      | 2             |
| options.fireScale 火焰效果中火焰部分的缩放比例，  | number      | 2             |
| options.smokeScale 火焰效果中烟雾部分的缩放比例， | number      | 2             |
| options.enableFire 是否显示火焰部分，默认为 true  | boolean     | false         |
| options.enableSmoke 是否显示烟雾部分，默认为 true | boolean     | false         |

调用方式：

```javascript
/**
 * 获取火焰效果的参数
 * @function getOptions
 * @return {Object} [options] 火焰效果的参数
 * @return {object} options.position 火焰效果位置
 * @return {number} options.scale 火焰效果整体的大小在原始基础上的缩放比例
 * @return {number} options.fireScale 火焰效果中火焰部分的大小在原始基础上的缩放比例
 * @return {number} options.smokeScale 火焰效果中烟雾部分的大小在原始基础上的缩放比例
 * @return {boolean} options.enableFire 是否显示火焰部分
 * @return {boolean} options.enableSmoke 是否显示烟雾部分
 *
 * */
var fire = new Engine.Plugins.Fire();
let op = fire.getOptions();
```

### setDistance

设置火焰效果的运动距离

| 名称     | 说明               | 类型   | 是否必须 | 示例 |
| -------- | ------------------ | ------ | -------- | ---- |
| distance | 火焰对象的距离比例 | number | 是       | 5    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰整体对象的运动距离比例
 * @function ParticleSystem.Fire.prototype.setDistance
 * @param {Number} distance 运动距离比例
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setDistance(5);
```

### setFireDistance

设置火焰效果的火焰部分运动距离

| 名称     | 说明     | 类型   | 是否必须 | 示例 |
| -------- | -------- | ------ | -------- | ---- |
| distance | 距离比例 | number | 是       | 5    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰效果的火焰部分运动距离
 * @function ParticleSystem.Fire.prototype.setFireDistance
 * @param {Number} distance 运动距离比例
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setFireDistance(5);
```

### setSmokeDistance

设置火焰效果的烟雾部分运动距离

| 名称     | 说明     | 类型   | 是否必须 | 示例 |
| -------- | -------- | ------ | -------- | ---- |
| distance | 距离比例 | number | 是       | 5    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置火焰效果的烟雾部分运动距离
 * @function ParticleSystem.Fire.prototype.setSmokeDistance
 * @param {Number} distance 运动距离比例
 * @return {void}
 */
var fire = new Engine.Plugins.Fire();
fire.setSmokeDistance(5);
```


# 爆炸效果

位于：Engine. Plugins. Blast, 爆炸效果类继承自火焰效果类，火焰效果类中的参数、方法都可以使用。以下的接口说明为爆炸效果独有的内容。

## 实例化

初始化爆炸效果

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| opt | 爆照效果参数对象 | 对象 Object | 否|{}|
| opt.risingSpeed | 爆炸上升速度 | Float  | 否|300.0|
| opt.firelifeAge | 火焰粒子生命周期 | Float  | 否|6.0|
| opt.fireParticles | 火焰粒子数目 | Number | 否|300|
| opt.fireOpacityTween | 火焰粒子透明时间插值对象 | 对象 Object | 否|{ "times": [0.7, 2.5], "values": [0.8, 0.0] }|
| opt.smokelifeAge | 烟雾粒子生命周期 | Float  | 否|6.0|
| opt.smokeParticles | 烟雾粒子数目 | Number | 否|300|
| opt.smokeOpacityTween | 烟雾粒子透明时间插值对象 | 对象 Object | 否|{ "times": [0.7, 2.5], "values": [0.8, 0.0] }|

```javascript
var blast = new Engine.Plugins.Blast(opt);
viewer3D.addExternalObject("blast", blast);
```

## 属性

## 方法

### run

执行一次火焰爆炸效果

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 | null | null | null   | null |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 | null  | null |

调用方式：

```javascript
/**
 * 执行一次火焰爆炸效果
 * @function run
 * @return {void}
 */
var blast = new Engine.Plugins.Blast();
viewer3D.addExternalObject("blast", blast);
blast.run(4);
```

### runLoop

执行多次或者循环执行爆炸效果

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| timerManager | 时间控制器 |对象 Object  |  是  | viewer3D.getTimerManager() |
| interval | 循环间隔 |Number  毫秒 |  是  | 8000 |
| times | 执行次数，0或者<0时，将循环执行 |Number   |  是  | 8 |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 |  null | null |

调用方式：

```javascript
/**
 * 执行一次火焰爆炸效果
 * @function runLoop
 * @return {void}
 */
var blast = new Engine.Plugins.Blast();
blast.setPosition({
    x: 81154.5416313465,
    y: 65333.943611312025,
    z: 3600
});
viewer3D.addExternalObject("blast", blast);
blast.runLoop(viewer3D.getTimerManager(), 8000, 0);
```

### stop

停止爆炸效果执行，将恢复到初始状态

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 | null  | null | null   | null |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 | null | null |

调用方式：

```javascript
/**
 * 停止爆炸效果执行，将恢复到初始状态
 * @function stop
 * @return {void}
 */
var blast = new Engine.Plugins.Blast();
blast.stop();
```

### pause

暂停爆炸执行，保留爆炸当前效果状态

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 | null  | null | null  | null |

| 返回值说明  | 类型        | 示例                                      |
| ------ | --------- | --------------------------------------- |
| 无 | null  | null |

调用方式：

```javascript
/**
 * 暂停爆炸执行，保留爆炸当前效果状态
 * @function pause
 * @return {void}
 */
var blast = new Engine.Plugins.Blast();
blast.pause();
```

### continue

继续执行爆炸效果，恢复暂停的爆炸动画

| 名称    | 说明         | 类型       | 是否必须 | 示例            |
| ----- | ---------- | -------- | ---- | ------------- |
| 无 | null | null | null   | null |

| 返回值说明  | 类型        | 示例   |
| ------ | --------- | --------------------------------------- |
| 无 | null  |  null |

调用方式：

```javascript
/**
 * 继续执行爆炸效果，恢复暂停的爆炸动画
 * @function pause
 * @return {void}
 */
var blast = new Engine.Plugins.Blast();
blast.continue();
```

```html
<!DOCTYPE html>
<html lang="zh-cn">

<head>
    <meta charset="UTF-8">
    <title>demo</title>
    <style>
        body {
            margin: 0;
            overflow: hidden;
            position: fixed;
        }
    </style>
    <link href="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.css" rel="stylesheet">
</head>

<body>
    <div id="viewport" class="viewport"></div>
    <script>
        const html = document.querySelector("html");
        document.querySelector(".viewport").style.width = html.clientWidth + 'px';
        document.querySelector(".viewport").style.height = html.clientHeight - 1 + 'px';
    </script>
    <script type="application/javascript" src="Engine.min.js"></script>
    <script>
        var option = {
            host: "http://engine.weigb.com",
            viewport: "viewport"
        };
        var viewer3D = new Engine.Viewer(option);
        viewer3D.addView("M1598257565598", "he3285593fdc4ea3b91784c5741ff8aa");
        viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_LOAD_COMPLETE, function(event) {
            var blast = new Engine.Plugins.Blast();
            blast.setPosition({
                x: 81154.5416313465,
                y: 65333.943611312025,
                z: 3600
            });
            viewer3D.addExternalObject((new Date()).getTime(), blast);
            blast.runLoop(viewer3D.getTimerManager(), 8000, 0);
        });
    </script>
</body>

</html>
```


# 烟雾效果类

位于：Engine.Plugins.Smoke

## 实例化

```javascript
var smoke = new Engine.Plugins.Smoke();
viewer3D.addExternalObject("smoke", smoke);
```

## 属性

## 方法

### getPosition

获取烟雾的插入点

| 返回值说明   | 类型        | 示例          |
| ------------ | ----------- | ------------- |
| 烟雾的插入点 | 对象 Object | {x:1,y:1,z:1} |

调用方式：

```javascript
/**
 * 获取烟雾的插入点
 * @function  getPosition
 * @return {Object} 烟雾的插入点 例如{x:1,y:1,z:1}
 */
var smoke = new Engine.Plugins.Smoke();
var position = smoke.getPosition();
```

### setPosition

设置烟雾对象的插入点

| 名称     | 说明         | 类型        | 是否必须 | 示例          |
| -------- | ------------ | ----------- | -------- | ------------- |
| position | 烟雾的插入点 | 对象 Object | 是       | {x:1,y:1,z:1} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置烟雾对象的插入点
 * @function  setPosition
 * @param {Object} position 烟雾的插入点 例如{x:1,y:1,z:1}
 * @return {void}
 */
var smoke = new Engine.Plugins.Smoke();
smoke.setPosition({ x: 1, y: 1, z: 1 });
```

### getScale

获取烟雾对象的缩放比例

| 返回值说明         | 类型        | 示例 |
| ------------------ | ----------- | ---- |
| 烟雾对象的缩放比例 | 数值 Number | 3    |

调用方式：

```javascript
/**
 * 获取烟雾对象的缩放比例
 * @function  getScale
 * @return {Number} 烟雾对象的缩放比例
 */
var smoke = new Engine.Plugins.Smoke();
smoke.getScale();
```

### setScale

设置烟雾对象的缩放比例

| 名称  | 说明               | 类型        | 是否必须 | 示例 |
| ----- | ------------------ | ----------- | -------- | ---- |
| scale | 烟雾对象的缩放比例 | 数值 Number | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置烟雾对象的缩放比例
 * @function setScale
 * @param {Number} scale 烟雾对象的缩放比例
 * @return {void}
 */
var smoke = new Engine.Plugins.Smoke();
smoke.setScale(4);
```

### setConsistence

设置烟雾浓度

| 名称        | 说明     | 类型       | 是否必须 | 示例 |
| ----------- | -------- | ---------- | -------- | ---- |
| consistence | 烟雾浓度 | 数值 Float | 是       | 2    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置烟雾对象的烟雾浓度
 * @function setScale
 * @param {float} consistence 烟雾浓度的缩放比例
 * @return {void}
 */
var smoke = new Engine.Plugins.Smoke();
smoke.setConsistence(4);
```

### setDistance

设置烟雾效果的运动距离

| 名称     | 说明     | 类型   | 是否必须 | 示例 |
| -------- | -------- | ------ | -------- | ---- |
| distance | 距离比例 | number | 是       | 5    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置烟雾效果的运动距离
 * @function setDistance
 * @param {Number} distance 运动距离比例
 * @return {void}
 */
var smoke = new Engine.Plugins.Smoke();
smoke.setDistance(5);
```


# 喷水效果

生成对象位于：Engine.Plugins.SprayWater 配置对象位于：Engine.Plugins.SprayWaterConfig

## SprayWaterConfig 配置文件说明

| 参数名称         | 说明                                                              | 类型             | 是否必须 | 示例                             |
| ---------------- | ----------------------------------------------------------------- | ---------------- | -------- | -------------------------------- |
| viewer           | viewer 对象                                                       | 对象 Engine.Color | 是       | new Engine.Viewer();              |
| color            | 水柱颜色                                                          | 对象 Engine.Color | 否       | new Engine.Color("#FFFFFF", 1.0); |
| originPosition   | 水柱的初始点坐标                                                  | 对象 {}          | 否       | {x: 0,y: 0,z: 0}                 |
| spread           | 水花扩散程度,效果随着值增大而增大                                 | Number           | 否       | 默认:1                           |
| scale            | 粒子比例                                                          | Number           | 否       | 默认:1                           |
| originPitch      | 初始俯仰值，单位为弧度，基于 XY 平面的一个旋转                    | Number           | 否       | 默认:0                           |
| originYaw        | 初始偏航值，单位为弧度，基于 z 轴的一个旋转                       | Number           | 否       | 默认:0                           |
| originRadius     | 初始半径，单位为毫米                                              | Number           | 否       | 默认:500                         |
| originIntensity  | 初始强度，影响喷射速度和距离，取值范围[0 , 3]，数值越大，强度越大 | Number           | 否       | 默认:0.5                         |
| particleQuantity | 水柱粒子数量，数值越高，粒子数越多                                | Number           | 否       | 默认:1                           |

## 实例化

```javascript
var sprayWater = new Engine.Plugins.SprayWater(Engine.Plugins.SprayWaterConfig);
```

## 属性

## 方法

### getOptions

获取喷水效果参数

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明                                                                    | 类型        | 示例              |
| ----------------------------------------------------------------------------- | ----------- | ----------------- |
| option 参数对象                                                               | object      |
| option.color 水柱颜色                                                         | Engine.Color | new Engine.Color() |
| option.scale 水柱缩小放大比例                                                 | Number      | 1                 |
| option.originPosition 水柱的点坐标                                            | Object      | {x:1,y:1,z:1 }    |
| option.originPitch 水柱俯仰值，单位为弧度                                     | Number      | 0                 |
| option.originYaw 水柱的偏航值，单位为弧度                                     | Number      | 1                 |
| option.originIntensity 强度，影响喷射速度和距离，取值范围[0 , 3],数值越大越强 | Number      | 1                 |
| option.originRadius 水柱的起始半径,单位为 mm                                  | Number      | 0                 |
| option.spread 水花扩散程度,值越大效果越明显                                   | Number      | 1                 |

调用方式：

```javascript
/**
 * 获取喷水效果参数
 * @function SprayWaterGroup.prototype.getOptions
 * @return {object} [option] 参数对象
 * @return {Engine.Color} option.color 水柱颜色
 * @return {Number} option.scale 水柱缩小放大比例
 * @return {Object} option.originPosition 水柱的初始点坐标
 * @return {Number} option.originPitch 水柱初始俯仰值，单位为弧度
 * @return {Number} option.originYaw 水柱的初始偏航值，单位为弧度
 * @return {Number} option.originIntensity 初始强度，影响喷射速度和距离，取值范围[0 , 3],数值越大越强
 * @return {Number} option.originRadius 水柱的起始半径,单位为mm
 * @return {Number} option.spread 水花扩散程度,值越大效果越明显
 */

let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.getOptions();
```

### setOptions

设置喷水效果参数

| 名称            | 说明                                                       | 类型        | 是否必须 | 示例              |
| --------------- | ---------------------------------------------------------- | ----------- | -------- | ----------------- |
| option          | 参数对象                                                   | object      | 否       |
| option.color    | 水柱颜色                                                   | Engine.Color | 否       | new Engine.Color() |
| scale           | 水柱缩小放大比例                                           | Number      | 否       | 1                 |
| originPosition  | 水柱的初始点坐标                                           | Object      | 否       | {x:1,y:1,z:1 }    |
| originPitch     | 水柱初始俯仰值，单位为弧度                                 | Number      | 否       | 0                 |
| originYaw       | 水柱的初始偏航值，单位为弧度                               | Number      | 否       | 1                 |
| originIntensity | 初始强度，影响喷射速度和距离，取值范围[0 , 3],数值越大越强 | Number      | 否       | 1                 |
| originRadius    | 水柱的起始半径,单位为 mm                                   | Number      | 否       | 0                 |
| spread          | 水花扩散程度,值越大效果越明显                              | Number      | 否       | 1                 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置喷水效果参数
 * @function SprayWaterGroup.prototype.setOptions
 * @param {object} [option] 参数对象
 * @param {Engine.Color} option.color 水柱颜色
 * @param {Number} option.scale 水柱缩小放大比例
 * @param {Object} option.originPosition 水柱的初始点坐标
 * @param {Number} option.originPitch 水柱初始俯仰值，单位为弧度
 * @param {Number} option.originYaw 水柱的初始偏航值，单位为弧度
 * @param {Number} option.originIntensity 初始强度，影响喷射速度和距离，取值范围[0 , 3],数值越大越强
 * @param {Number} option.originRadius 水柱的起始半径,单位为mm
 * @param {Number} option.spread 水花扩散程度,值越大效果越明显
 */
let op = {
	color: new Engine.Color(),
	originPosition: {
		x: 1,
		y: 1,
		z: 1,
	},
	originPitch: 1,
	originYaw: 1,
	originRadius: 0,
	originIntensity: 0.5,
	spread: 1,
	scale: 1,
};
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.setOptions(op);
```

### hide

隐藏喷水效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏喷水效果对象
 * @function hide
 * @return {void}
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.hide();
```

### play

喷水开始,创建喷水对象的时候，内部会自动执行这个方法

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 喷水开始
 * @function play
 * @return {void}
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.play(400);
```

### setAnimationInterval

设置喷水效果动画时间间隔

| 名称     | 说明                | 类型        | 是否必须 | 示例 |
| -------- | ------------------- | ----------- | -------- | ---- |
| interval | 间隔时间,单位为毫秒 | 数值 Number | 是       | 100  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置喷水效果动画时间间隔
 * @function setScale
 * @param {float} interval 间隔时间,单位为毫秒
 * @return {void}
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.setAnimationInterval(400);
```

### setSpaceScale

设置水流效果空间缩放

| 名称  | 说明         | 类型        | 是否必须 | 示例 |
| ----- | ------------ | ----------- | -------- | ---- |
| scale | 空间缩放比例 | 数值 Number | 是       | 1    |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置喷水效果空间缩放比例
 * @function setSpaceScale
 * @param {Number} scale 效果空间缩放比例
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.setSpaceScale(5);
```

### show

显示喷水效果对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示喷水效果对象
 * @function show
 * @return {void}
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.show();
```

### stop

停止喷水

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 停止喷水
 * @function stop
 * @return {void}
 */
let sprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
let sprayWater = new Engine.Plugins.SprayWater(sprayWaterConfig);
sprayWater.stop();
```

### 完整样例

完整样例

```html
<!DOCTYPE html>
<html lang="zh-cn">
	<head>
		<meta charset="UTF-8" />
		<title>demo</title>
		<style>
			body {
				margin: 0;
				overflow: hidden;
				position: fixed;
			}
		</style>
		<link href="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.css" rel="stylesheet" />
	</head>
	<body>
		<div id="viewport" class="viewport"></div>
		<script>
			const html = document.querySelector("html");
			document.querySelector(".viewport").style.width = html.clientWidth + "px";
			document.querySelector(".viewport").style.height = html.clientHeight - 1 + "px";
		</script>
		<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>
		<script type="application/javascript" src="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.js"></script>
		<script>
			var option = {
				host: "http://engine.weigb.com",
				viewport: "viewport",
			};
			var viewer3D = new Engine.Viewer(option);
			viewer3D.addView("M1598257565598", "he3285593fdc4ea3b91784c5741ff8aa");
			viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_LOAD_COMPLETE, function (event) {
				let SprayWaterConfig = new Engine.Plugins.SprayWaterConfig();
				SprayWaterConfig.color.r = 231;
				SprayWaterConfig.color.g = 254;
				SprayWaterConfig.color.b = 255;
				SprayWaterConfig.viewer = viewer3D;
				SprayWaterConfig.originPitch = 0.5;
				SprayWaterConfig.originYaw = 3;
				SprayWaterConfig.originRadius = 50;
				SprayWaterConfig.originIntensity = 0.2;
				SprayWaterConfig.scale = 5;
				SprayWaterConfig.originPosition = {
					x: 66038.61120224059,
					y: 46350.2137254963,
					z: -41.97374815331568,
				};
				SprayWaterConfig.particleQuantity = 105;
				SprayWaterConfig.spread = 3.2;
				let sprayWaterEffect = new Engine.Plugins.SprayWater(SprayWaterConfig);
			});
		</script>
	</body>
</html>
```


# 热力图使用文档

## 初始化

热力图

| 名称           | 说明          | 类型   | 是否必须 | 默认值 |
| -------------- | ------------- | ------ | -------- | ------ |
| props          | 初始化参数    | object | Y        | false  |
| props.viewer3D | viewer3D 实例 | object | Y        | false  |

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 设置热力图特效 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/heatMap`)" href="">去体验</a> |

## 方法

### createHeatmap

创建热力图

| 名称                   | 说明                                    | 类型           | 是否必须 | 默认值 |
| ---------------------- | --------------------------------------- | -------------- | -------- | ------ |
| opt                    | heatMap config                          | object         | Y        | false  |
| opt.data               | 热力图数据，每个点的辐射半径默认是 1000 | object         | Y        | false  |
| opt.data.min           | 最低热源的热力                          | number         | Y        | false  |
| opt.data.max           | 最高热源的热力                          | number         | Y        | false  |
| opt.data.data          | 热源点数据                              | Array.<object> | Y        | false  |
| opt.data.data[].point  | 热源坐标，包含 x、y、z                  | object         | Y        | false  |
| opt.data.data[].value  | 热源的热力值                            | number         | Y        | false  |
| opt.data.data[].radius | 热源的辐射半径                          | number         | N        | false  |
| opt.boundary           | 热力图边界，包含 x、y、z                | Array.<object> | Y        | false  |
| opt.quality            | 热力图质量，建议不要超过 1              | number         | N        | false  |

| 返回值说明                                                   | 类型   |
| ------------------------------------------------------------ | ------ |
| 创建结果。一定包含 code。如果成功则包含 id，否则包含错误信息 | object |

### createHeatmap3D

创建新的 3D 峰状热力图

| 名称                   | 说明                                    | 类型           | 是否必须 | 默认值 |
| ---------------------- | --------------------------------------- | -------------- | -------- | ------ |
| opt                    | heatMap config                          | object         | Y        | false  |
| opt.data               | 热力图数据，每个点的辐射半径默认是 1000 | object         | Y        | false  |
| opt.data.min           | 最低热源的热力                          | number         | Y        | false  |
| opt.data.max           | 最高热源的热力                          | number         | Y        | false  |
| opt.data.data          | 热源点数据                              | Array.<object> | Y        | false  |
| opt.data.data[].point  | 热源坐标，包含 x、y、z                  | object         | Y        | false  |
| opt.data.data[].value  | 热源的热力值                            | number         | Y        | false  |
| opt.data.data[].radius | 热源的辐射半径                          | number         | N        | false  |
| opt.boundary           | 热力图边界，包含 x、y、z                | Array.<object> | Y        | false  |

| 返回值说明                                                   | 类型   |
| ------------------------------------------------------------ | ------ |
| 创建结果。一定包含 code。如果成功则包含 id，否则包含错误信息 | object |

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 3D峰状热力图 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/PeakHeatMap`)" href="">去体验</a> |

### createSphereHeatmap

创建普通球状的三维热力图，带动画，球的半径从小到大做动画

| 名称                   | 说明                                    | 类型           | 是否必须 | 默认值 |
| ---------------------- | --------------------------------------- | -------------- | -------- | ------ |
| opt                    | heatMap config                          | object         | Y        | false  |
| opt.data               | 热力图数据，每个点的辐射半径默认是 1000 | object         | Y        | false  |
| opt.data.min           | 最低热源的热力                          | number         | Y        | false  |
| opt.data.max           | 最高热源的热力                          | number         | Y        | false  |
| opt.data.data          | 热源点数据                              | Array.<object> | Y        | false  |
| opt.data.data[].point  | 热源坐标，包含 x、y、z                  | object         | Y        | false  |
| opt.data.data[].value  | 热源的热力值                            | number         | Y        | false  |
| opt.data.data[].radius | 热源的辐射半径                          | number         | N        | false  |

| 返回值说明                                                   | 类型   |
| ------------------------------------------------------------ | ------ |
| 创建结果。一定包含 code。如果成功则包含 id，否则包含错误信息 | object |

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 球状三维热力图 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/createSphereHeatmap`)" href="">去体验</a> |

### createSphereColorOverrideHeatmap

创建球空间颜色覆盖类型的热力图；
这种实现方式要在 shader 中处理，会消耗一定性能，受 GPU 限制，最多支持 150 个热力源，不建议大数据集使用；
只允许创建一个该类型的热力图，重复创建会覆盖之前的；

| 名称                   | 说明                                    | 类型           | 是否必须 | 默认值 |
| ---------------------- | --------------------------------------- | -------------- | -------- | ------ |
| opt                    | heatMap config                          | object         | Y        | false  |
| opt.data               | 热力图数据，每个点的辐射半径默认是 1000 | object         | Y        | false  |
| opt.data.min           | 最低热源的热力                          | number         | Y        | false  |
| opt.data.max           | 最高热源的热力                          | number         | Y        | false  |
| opt.data.data          | 热源点数据                              | Array.<object> | Y        | false  |
| opt.data.data[].point  | 热源坐标，包含 x、y、z                  | object         | Y        | false  |
| opt.data.data[].value  | 热源的热力值                            | number         | Y        | false  |
| opt.data.data[].radius | 热源的辐射半径                          | number         | N        | false  |

| 返回值说明                                                   | 类型   |
| ------------------------------------------------------------ | ------ |
| 创建结果。一定包含 code。如果成功则包含 id，否则包含错误信息 | object |

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 球空间颜色覆盖热力图 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/overlayHeatMap`)" href="">去体验</a> |

### updateHeatmap

更新热力图

| 名称     | 说明                                                            | 类型   | 是否必须 | 默认值 |
| -------- | --------------------------------------------------------------- | ------ | -------- | ------ |
| opt      | heatMap config                                                  | object | Y        | false  |
| opt.id   | 热力图 id                                                       | string | Y        | false  |
| opt.data | 热力图数据，每个点的辐射半径默认是 1000。数据内容与创建接口相同 | object | Y        | false  |

| 返回值说明   | 类型    |
| ------------ | ------- |
| 是否更新成功 | boolean |

### removeHeatmap

移除热力图

| 名称 | 说明      | 类型   | 是否必须 | 默认值 |
| ---- | --------- | ------ | -------- | ------ |
| id   | 热力图 id | string | Y        | false  |

| 返回值说明   | 类型    |
| ------------ | ------- |
| 是否移除成功 | boolean |

### 完整样例

完整样例

```html
<!DOCTYPE html>
<html lang="zh-cn">
	<head>
		<meta charset="UTF-8" />
		<title>demo</title>
		<style>
			body {
				margin: 0;
				overflow: hidden;
				position: fixed;
			}
		</style>
		<link href="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.css" rel="stylesheet" />
	</head>
	<body>
		<div id="viewport" class="viewport"></div>
		<script>
			const html = document.querySelector("html");
			document.querySelector(".viewport").style.width = html.clientWidth + "px";
			document.querySelector(".viewport").style.height = html.clientHeight - 1 + "px";
		</script>
		<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>
		<script type="application/javascript" src="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.js"></script>
		<script>
			document.body.onload = function () {
				const Engine = window.Engine;
				const option = {
					host: "//engine.weigb.com",
					viewport: "viewport",
				};
				const viewer3D = new Engine.Viewer(option);
				new ENGINEUI({
					viewer3D: viewer3D,
					Engine: Engine,
				});
				viewer3D.addView("M1577676674083", "enginealpha");
				viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_LOAD_COMPLETE, (e) => {
					if (e.dataSetId === "M1577676674083") {
						const h = new Engine.Plugins.Heatmap({ viewer3D: viewer3D });
						const rst = h.createHeatmap({
							data: {
								min: 0,
								max: 1000,
								data: [
									{
										point: { x: -3995.8253658393064, y: 1570.6045528759387, z: 10134.577951205827 },
										value: 800,
										radius: 1000,
									},
									{
										point: { x: -6828.009980967197, y: 2180.024457386804, z: 9860.33899417594 },
										value: 1000,
										radius: 1000,
									},
								],
							},
							boundary: [
								{ x: -3928.6342761873707, y: -1537.5230442459967, z: 11532.714575715683 },
								{ x: -8226.37413133913, y: 2761.4719768914993, z: 9598.687610398825 },
								{ x: 371.75597137149725, y: 2763, z: 9597.975697604017 },
							],
						});
						console.info(rst);
					}
				});
			};
		</script>
	</body>
</html>
```


# 轨迹模拟

## 初始化

| 名称           | 说明     | 类型   | 是否必须 | 默认值 |
| -------------- | -------- | ------ | -------- | ------ |
| props          |          | object | Y        | false  |
| props.viewer3D | viewer3D | object | Y        | false  |
| props.dataSetId | dataSetId | object | Y        | false  |

调用示例

```javascript
const simulator = new Engine.Plugins.TrackSimulator({
	viewer3D,
	dataSetId: "M1234567890",
});
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 路径轨迹模拟 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/track`)" href="">去体验</a> |

## 方法

### addTrack

增加轨迹模拟路线

| 名称             | 说明                                                                         | 类型            | 是否必须 | 默认值 |
| ---------------- | ---------------------------------------------------------------------------- | --------------- | -------- | ------ |
| opt              |                                                                              | object          | Y        | false  |
| opt.elementId | 元素 key                                                                     | string          | Y        | false  |
| opt.points       | 曲线路径的关键点（至少 2 个）                                                | Array.<Vector3> | Y        | false  |
| opt.num          | 整条路径在模拟的时候需要取点的数量（数量越多，路线绘制越精确，计算耗时越久） | number          | Y        | false  |
| opt.closed       | 是否闭合                                                                     | boolean         | N        | false  |
| opt.color        | 颜色，默认随机色                                                             | THREE.Color     | N        | false  |
| opt.debug        | 是否开启 debug 模式，开启则绘制路线                                          | boolean         | N        | false  |

| 返回值说明 | 类型   |
| ---------- | ------ |
| 路径 id    | string |

调用示例

```javascript
const id = simulator.addTrack({
	elementId: "M1234567890_114514",
	points: [
		new THREE.Vector3(-4000, 3000, 12000),
		new THREE.Vector3(0, -1000, 12000),
		new THREE.Vector3(-4000, -5000, 12000),
	],
	num: 100,
	color: "skyblue",
});
```

### appendTrack

在已有轨迹中追加路线

| 名称        | 说明                                                                                 | 类型            | 是否必须 | 默认值 |
| ----------- | ------------------------------------------------------------------------------------ | --------------- | -------- | ------ |
| opt         |                                                                                      | object          | Y        | false  |
| opt.trackId | 轨迹 id                                                                              | string          | Y        | false  |
| opt.points  | 曲线路径的关键点（至少 2 个）                                                        | Array.<Vector3> | Y        | false  |
| opt.num     | 整条路径在模拟的时候需要取点的数量（数量越多，路线绘制越精确，元素移动需要时间越长） | number          | Y        | false  |
| opt.closed  | 是否闭合                                                                             | boolean         | N        | false  |
| opt.debug   | 是否开启 debug 模式，开启则绘制路线                                                  | boolean         | N        | false  |

调用示例

```javascript
simulator.appendTrack({
	trackId: id,
	points: [
		new THREE.Vector3(-4000, -5000, 12000),
		new THREE.Vector3(-8000, -1000, 12000),
		new THREE.Vector3(-4000, 3000, 12000),
	],
	num: 100,
	color: "skyblue",
});
```

### removeTrack

移除轨迹

| 名称    | 说明    | 类型   | 是否必须 | 默认值 |
| ------- | ------- | ------ | -------- | ------ |
| trackId | 轨迹 id | string | Y        | false  |

调用示例

```javascript
simulator.removeTrack(id);
```

### startMove

轨迹模拟

每两个点的时间间隔是浏览器决定的。用户机器性能越好，刷新率越高

| 名称         | 说明                                                                                                                                                                        | 类型     | 是否必须 | 默认值 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------- | ------ |
| opt          |                                                                                                                                                                             | object   | Y        | false  |
| opt.trackId  | 轨迹 id                                                                                                                                                                     | string   | Y        | false  |
| opt.startDir | 元素正方向向量                                                                                                                                                              | Vector3  | Y        | false  |
| opt.pointFn  | 位置变化函数。输入轨迹 id，当前元素位置的百分比（每段路径单独计算，例如一个轨迹有两段，则百分比范围为 0-1、1-2），当前位置。输出下一个时刻的位置百分比。默认每次前进 0.01。 | function | N        | false  |

| 返回值说明 | 类型                                                                           |
| ---------- | ------------------------------------------------------------------------------ |
|            | Promise.<{code: "success", trackId: string}, {code: "error", message: string}> |

调用示例

```javascript
simulator.startMove({
	trackId: id,
	startDir: new THREE.Vector3(1, 0, 0),
	pointFn: (_1, p) => parseFloat((p + 0.01).toFixed(2)),
});
```

### alternateTrack

内部方法， 将一条路径取反

| 名称    | 说明    | 类型   | 是否必须 | 默认值 |
| ------- | ------- | ------ | -------- | ------ |
| trackId | 轨迹 id | string | Y        | false  |

调用示例

```javascript
simulator.alternateTrack(id);
```

### elementsTrackSimulator

多元素复杂运动，支持反复、无限运动、速度、方向
去掉了 startMove 元素正方向向量

| 名称              | 说明                                                                                                                                                                        | 类型              | 是否必须 | 默认值 |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------- | ------ |
| opt               |                                                                                                                                                                             | object            | Y        | false  |
| opt.elementIds | 轨迹 id                                                                                                                                                                     | string 或者 Array | Y        | false  |
| opt.direction     | 运动方向                                                                                                                                                                    | Vector3           | Y        | false  |
| opt.length        | 运动距离                                                                                                                                                                    | number            | Y        | false  |
| opt.alternate     | 是否反复                                                                                                                                                                    | boolean           | Y        | false  |
| opt.count         | 运动次数                                                                                                                                                                    | string or number  | Y        | false  |
| opt.pointFn       | 位置变化函数。输入轨迹 id，当前元素位置的百分比（每段路径单独计算，例如一个轨迹有两段，则百分比范围为 0-1、1-2），当前位置。输出下一个时刻的位置百分比。默认每次前进 0.01。 | function          | N        | false  |
| opt.debug         | 是否开启 debug 模式，开启则绘制路线                                                                                                                                         | boolean           | Y        | false  |

调用示例

```javascript
simulator.elementsTrackSimulator({
	elementIds,
	direction,
	length,
	pointFn,
	alternate,
	count,
	debug,
});
```

### 完整样例

完整样例

```html
<!DOCTYPE html>
<html lang="zh-cn">
	<head>
		<meta charset="UTF-8" />
		<title>demo</title>
		<style>
			body {
				margin: 0;
				overflow: hidden;
				position: fixed;
			}
		</style>
		<link href="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.css" rel="stylesheet" />
	</head>
	<body>
		<div id="viewport" class="viewport"></div>
		<script>
			const html = document.querySelector("html");
			document.querySelector(".viewport").style.width = html.clientWidth + "px";
			document.querySelector(".viewport").style.height = html.clientHeight - 1 + "px";
		</script>
		<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>
		<script type="application/javascript" src="http://engine.weigb.com/static/UI/latest/ENGINEUI.min.js"></script>
		<script>
			document.body.onload = function () {
				const Engine = window.Engine;
				const option = {
					host: "//engine.weigb.com",
					viewport: "viewport",
				};
				const viewer3D = new Engine.Viewer(option);
				new ENGINEUI({
					viewer3D: viewer3D,
					Engine: Engine,
				});
				viewer3D.addView("M1577676674083", "enginealpha");
				viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_LOAD_COMPLETE, (e) => {
					if (e.dataSetId === "M1577676674083") {
						let t = new Engine.Plugins.TrackSimulator({
							viewer3D: viewer3D,
							dataSetId: "M1577676674083",
						});
						const three = Engine.THREE;
						let id = t.addTrack({
							elementId: "M1577676674083_234936",
							points: [
								new three.Vector3(-4000, 3000, 12000),
								new three.Vector3(0, -1000, 12000),
								new three.Vector3(-4000, -5000, 12000),
							],
							num: 100,
							debug: true,
							color: "skyblue",
						});
						t.appendTrack({
							trackId: id,
							points: [
								new three.Vector3(-4000, -5000, 12000),
								new three.Vector3(-8000, -1000, 12000),
								new three.Vector3(-4000, 3000, 12000),
							],
							num: 100,
							color: "skyblue",
							debug: true,
						});

						function easeInOutQuint(x) {
							return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
						}

						let i = 0;
						t.startMove({
							trackId: id,
							startDir: new three.Vector3(1, 0, 0),
							pointFn: (_1, p) => {
								i = Number((i + 0.005).toFixed(3));
								let x = i - Math.trunc(i);
								return easeInOutQuint(x) + Math.trunc(i);
							},
						});
					}
				});
			};
		</script>
	</body>
</html>
```


# 箭头组件

## 创建组件管理对象

new ArrowManager(props)

| 名称                      | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | 类型                                       | 是否必须 | 默认值                                                                                                                                                                                                      | 示例说明                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| props.viewer3D            | viewer3D 实例                                                                                                                                                                                                                                                                                                                                                                                                                                                              | object                                     | Y        | 无                                                                                                                                                                                                          |                                                                       |
| props.opt                 | 组件参数及路径信息                                                                                                                                                                                                                                                                                                                                                                                                                                                         | object                                     | Y        | 无                                                                                                                                                                                                          |                                                                       |
| props.opt.points          | 1：一组描述箭头路径的点位数组，每个点位由一个对象组成,每个对象由 x,y,z 三个属性描述三维空间坐标。插件会根据点位对象生成箭头路径，由第一个点位对象和第二个点位对象生成路径 1，由第二点位对象和第三个点位对象生成路径 2，以此类推。<br />2：此数组对象至少包含两个点位对象。                                                                                                                                                                                                 | Array                                      | Y        | 无                                                                                                                                                                                                          | [{x:0,y:0,z:0},{x:50,y:50,z:50},...]                                  |
| props.opt.arrowShape      | 描述箭头形状参数                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Object                                     | N        | arrowShape:{triangleBottomLength:400,//等腰三角形底边长度 triangleBottomHeight:260,//等腰三角形底边高度 rectangleLength: 500,//矩形长度 rectangleWidth: 180,//矩形宽度 arrowHeight: 80//箭头数据集高度<br />} | 与默认值相似                                                          |
| props.opt.speed           | 描述箭头每次移动距离，此参数可以初始化是设置，也可在初始化后通过接口函数重新<br /> 指定大小。                                                                                                                                                                                                                                                                                                                                                                              | float                                      | N        | 5                                                                                                                                                                                                           | 与默认值相似                                                          |
| props.opt.spacing         | 描述箭头间隔距离                                                                                                                                                                                                                                                                                                                                                                                                                                                           | float                                      | N        | 100                                                                                                                                                                                                         | 与默认值相似                                                          |
| props.opt.colors          | 1：表示箭头颜色对象，此对象包含对所有路径上的箭头指定的颜色,例如对第一条路径指定 红色,1 代表第一次路径，程序默认 1 为第一条路径，default 当对象 无法确定颜色的时候会使用 default 指定的颜色。<br />2：当 colors 属性和 materials 属性都不存在的时候,插件会采用以颜色值为 0xa1d5d6,透明度为 0.8 的基础材质对象作为箭头默认材质。<br />3：colors 属性生成的材质对象都是基础材质对象，不支持透明度设置，如果想对箭头进行更高级的材质设置，请使用 materials 属性设置箭头颜色。 | Object                                     | N        | 颜色值为：0xa1d5d6,透明度为 0.8 的基础材质对象                                                                                                                                                              | colors:{ 1:0xFF0000， default: 0x00ff00; }                            |
| props.opt.materials       | 1：表示箭头材质对象，形式与 colors 对象相似，只不过对每条路径指定的材质不是颜色，而是 THREEJS 生产的材质对象，材质对象也存在 default 值。<br />2：materials 属性优先级高于 colors 属性，对同一条路径指定的颜色值和材质对象，材质属性会覆盖颜色属性。                                                                                                                                                                                                                       | Object                                     | N        | 无                                                                                                                                                                                                          | 参考 coloers 属性示例说明                                             |
| props.opt.materialsUpdate | 表示箭头路径发生改变的时候，箭头颜色是否变化<br />fixed:表示箭头在路径发生变化的时候，颜色不会改变。<br />path:表示箭头在路径发生变化的时候，颜色会发生改变。                                                                                                                                                                                                                                                                                                              | string:[fixed&#124;path]                   | N        | 'fixed'                                                                                                                                                                                                     | materialsUpdat:'fixed'                                                |
| props.opt.materialsInit   | 1：这个参数用于指定箭头的初始材质，是按照箭头初始时路径指定箭头材质，还是按照箭头的默认材质指定箭头材质<br />2：当箭头入场模式(enterScene:'progressive')为渐进式入场，并更新箭头材质属性为跟随路径模式(materialsUpdat:'path')时,materialsInit 在场景数据集显示效果是无意义的。                                                                                                                                                                                               | string:[default&#124;path]                 | N        | 'default'                                                                                                                                                                                                   | materialsInit:'default'                                               |
| props.opt.offset          | 1：描述箭头在路径上产生的偏移量参数，由于箭头只是按照路径生成排列或者移动轨迹，但是没有考虑在排列过程中被遮挡的情况，此参数用来调整箭头方向避免被遮挡。<br /> 2:offset 使用形式与 colors 属性相似，但是 offset 内不包含默认偏移量属性,也就是无法通过一个值设置所有路径的偏移量。<br /> depth：此参数表示箭头距离路径的高度。<br /> angle：此参数表示箭头以路径为轴旋转的角度。                                                                                             | Object                                     | N        | 无                                                                                                                                                                                                          | offset：{ 1: { depth: 20, angle: -60, },... }                         |
| props.opt.enterSceMod     | 描述箭头的入场模式<br />cover：箭头全部排列在路径上。<br />progressive:箭头会从起始点一个个渐进进入场景。                                                                                                                                                                                                                                                                                                                                                                  | string:[cover&#124;progressive]            | N        | 'cover'                                                                                                                                                                                                     | enterSceMod:'cover'                                                   |
| props.opt.createMode      | 表示箭头创建方式 space：按照空间计算创建箭头数量，主要是依据路径长度，箭头长度，箭头间隔等计算生成箭头的数量<br />number：按照用户指定数量创建箭头                                                                                                                                                                                                                                                                                                                         | string:[space&#124;number]                 | N        | 'space'                                                                                                                                                                                                     | createMode:'space'                                                    |
| props.opt.arrowAmount     | 创建箭头数量，当创建模式为按照数量创建的时候，会根据 arrowAmount 属性创建相应个数箭<br />头                                                                                                                                                                                                                                                                                                                                                                                | number                                     | N        | 无                                                                                                                                                                                                          | arrowAmount:100                                                       |
| props.opt.intervalMode    | 此参数表示当按照空间初始箭头的情况下 余下空间如何使用<br />free：表示把余下空间平均到每个箭头之间的间隔空间中，在展示效果中箭头与箭头之间的距离会更平均，不向 strict 状态下首尾箭头会出现较大的间隔<br />strict：表示余下空间不做处理，空间直接闲置                                                                                                                                                                                                                        | string:[free&#124;strict]                  | N        | "free"                                                                                                                                                                                                      | intervalMode:'free'                                                   |
| props.opt.customizeMesh   | 表示是否自定义箭头的几何形状，箭头在旋转或者移动的时候默认的初始向量是(1,0,0),箭头的<br />长度是几何体 X 轴的长度                                                                                                                                                                                                                                                                                                                                                          | boolean                                    | N        | false                                                                                                                                                                                                       | customizeMesh:false                                                   |
| props.opt.mesh            | 在用户自定义几何体形状的情况，表示自定义的几何对象                                                                                                                                                                                                                                                                                                                                                                                                                         | THREE.Mesh                                 | N        | 无                                                                                                                                                                                                          | mesh:mesh                                                             |
| props.opt.meshLength      | 在用户自定义几何体形状的情况，表示自定义的几何对象的长度,主要是 x 轴长度                                                                                                                                                                                                                                                                                                                                                                                                   | float                                      | N        | 无                                                                                                                                                                                                          | mesh:mesh                                                             |
| props.opt.callback        | 当箭头进入或者离开一段路径的时候，会触发 callback 对象内回调函数,并返回触发事件的 mesh<br />对象和所在路径的路径对象<br />enter：当函数进入到某段路径的时候会触发执行。<br />out:当函数离开某段路径的时候会执行                                                                                                                                                                                                                                                            | Object:{enter:function,out:function<br />} | N        | 无                                                                                                                                                                                                          | callback:{enter:function(mesh,path){}out:function(mesh,path){}<br />} |

## 实例对象方法说明

| 函数名                 | 使用说明                                                                                                                              | 参数  | 是否建议用户调用 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------- |
| translationPath        | 处理用户参数，对参数进行格式化                                                                                                        | 无    | 否               |
| calculationPathOffset  | 计算箭头在路径变换的时候做的路径旋转角度路径偏移等                                                                                    | 无    | 否               |
| calculationArrowAmount | 计算生成箭头的数量                                                                                                                    | 无    | 否               |
| createMaterialArray    | 创建箭头的材质                                                                                                                        | 无    | 否               |
| createArrowArray       | 创建箭头数组                                                                                                                          | 无    | 否               |
| initPosition           | 初始化箭头位置                                                                                                                        | 无    | 否               |
| init                   | 内部依次执行下列函数 translationPath,calculationPathOffset,calculationArrowAmount,createMaterialArray,createArrowArray,initPostition, | 无    | 是               |
| setSpeed               | 设置箭头流速                                                                                                                          | float | 是               |
| startFlow              | 开启箭头流动                                                                                                                          | 无    | 是               |
| stopFlow               | 关闭箭头流动                                                                                                                          | 无    | 是               |
| updatePosition         | 对所有箭头执行一次位置更新，更新距离为 speed 数值，用户可以通过此函数灵活控制箭头移动时间间隔                                         | 无    | 可以调用         |
| hide                   | 隐藏所有箭头                                                                                                                          | 无    | 是               |
| show                   | 显示所有箭头                                                                                                                          | 无    | 是               |
| clear                  | 删除所有创建的 mesh 对象                                                                                                              | 无    | 可以调用         |

### translationPath

处理用户参数，对参数进行格式化

| 名称            | 说明                           | 是否需要参数 | 类型 | 是否必须 | 示例 |
| --------------- | ------------------------------ | ------------ | ---- | -------- | ---- |
| translationPath | 处理用户参数，对参数进行格式化 | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**不建议在不了解插件的情况下使用
 * 处理用户参数，对参数进行格式化
 * @return {number} - 相对缩放速度
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.translationPath();
```

### calculationPathOffset

计算箭头在路径变换的时候做的路径旋转角度路径偏移等

| 名称                  | 说明                                               | 是否需要参数 | 类型 | 是否必须 | 示例 |
| --------------------- | -------------------------------------------------- | ------------ | ---- | -------- | ---- |
| calculationPathOffset | 计算箭头在路径变换的时候做的路径旋转角度路径偏移等 | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**不建议在不了解插件的情况下使用
 * 计算箭头在路径变换的时候做的路径旋转角度路径偏移等
 * @return {number} - 相对缩放速度
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.calculationPathOffset();
```

### calculationArrowAmount

计算生成箭头的数量

| 名称                   | 说明               | 是否需要参数 | 类型 | 是否必须 | 示例 |
| ---------------------- | ------------------ | ------------ | ---- | -------- | ---- |
| calculationArrowAmount | 计算生成箭头的数量 | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**不建议在不了解插件的情况下使用
 * 计算生成箭头的数量
 * @return {number} - 相对缩放速度
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.calculationArrowAmount();
```

### createMaterialArray

创建箭头的材质

| 名称                | 说明           | 是否需要参数 | 类型 | 是否必须 | 示例 |
| ------------------- | -------------- | ------------ | ---- | -------- | ---- |
| createMaterialArray | 创建箭头的材质 | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**不建议在不了解插件的情况下使用
 * 计算生成箭头的数量
 * @return {number} - 相对缩放速度
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.createMaterialArray();
```

### initPostition

初始化箭头位置

| 名称          | 说明           | 是否需要参数 | 类型 | 是否必须 | 示例 |
| ------------- | -------------- | ------------ | ---- | -------- | ---- |
| initPostition | 初始化箭头位置 | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**不建议在不了解插件的情况下使用
 * 初始化箭头位置
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.initPostition();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 初始化箭头位置 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/multipleTypesArrows`)" href="">去体验</a> |

### init

初始化箭头

| 名称 | 说明                                                                                                                                  | 是否需要参数 | 类型 | 是否必须 | 示例 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---- | -------- | ---- |
| init | 内部依次执行下列函数 translationPath,calculationPathoffset,calculationArrowAmount,createMaterialArray,createArrowArray,initPostition, | 无           | 无   | 否       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.init();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 初始化箭头 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/regularArrows`)" href="">去体验</a> |

### setSpeed

设置箭头流速

| 名称 | 说明         | 是否需要参数 | 类型  | 是否必须 | 示例                         |
| ---- | ------------ | ------------ | ----- | -------- | ---------------------------- |
| init | 设置箭头流速 | 需要         | float | 是       | bosArrowArray.setSpeed(100); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**
 * 设置箭头流速
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.init();
bosArrowArray.setSpeed(100);
```

### startFlow

开启箭头流动

| 名称      | 说明         | 是否需要参数 | 类型 | 是否必须 | 示例                       |
| --------- | ------------ | ------------ | ---- | -------- | -------------------------- |
| startFlow | 开启箭头流动 | 否           | 无   | 否       | bosArrowArray.startFlow(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**开启箭头流动
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.init();
bosArrowArray.startFlow();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 开启箭头流动 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/flowEffectArrows`)" href="">去体验</a> |

### stopFlow

关闭箭头流动

| 名称     | 说明         | 是否需要参数 | 类型 | 是否必须 | 示例                      |
| -------- | ------------ | ------------ | ---- | -------- | ------------------------- |
| stopFlow | 停止箭头流动 | 否           | 无   | 否       | bosArrowArray.stopFlow(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**停止箭头流动
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.stopFlow();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 关闭箭头流动 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/regularArrows`)" href="">去体验</a> |

### updatePosition

对所有箭头执行一次位置更新，更新距离为 speed 数值，用户可以通过此函数灵活控制箭头移动时间间隔

| 名称           | 说明                                                                                          | 是否需要参数 | 类型 | 是否必须 | 示例                            |
| -------------- | --------------------------------------------------------------------------------------------- | ------------ | ---- | -------- | ------------------------------- |
| updatePosition | 对所有箭头执行一次位置更新，更新距离为 speed 数值，用户可以通过此函数灵活控制箭头移动时间间隔 | 否           | 无   | 否       | bosArrowArray.updatePosition(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**对所有箭头执行一次位置更新操作
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.updatePosition();
```

### hide

隐藏所有箭头

| 名称 | 说明         | 是否需要参数 | 类型 | 是否必须 | 示例                  |
| ---- | ------------ | ------------ | ---- | -------- | --------------------- |
| hide | 隐藏所有箭头 | 否           | 无   | 否       | bosArrowArray.hide(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**隐藏所有箭头
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.hide();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 隐藏箭头 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/regularArrows`)" href="">去体验</a> |

### show

显示所有箭头

| 名称 | 说明         | 是否需要参数 | 类型 | 是否必须 | 示例                  |
| ---- | ------------ | ------------ | ---- | -------- | --------------------- |
| show | 显示所有箭头 | 否           | 无   | 否       | bosArrowArray.show(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**显示所有箭头
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.show();
```
**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 显示箭头 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/regularArrows`)" href="">去体验</a> |

### clear

删除所有创建的 mesh 对象

| 名称  | 说明                     | 是否需要参数 | 类型 | 是否必须 | 示例                   |
| ----- | ------------------------ | ------------ | ---- | -------- | ---------------------- |
| clear | 删除所有创建的 mesh 对象 | 否           | 无   | 否       | bosArrowArray.clear(); |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | 无   | null |

调用方式：

```javascript
/**删除所有创建的mesh对象
 * 初始化箭头
 */
let bosArrowArray = new Engine.Plugins.ArrowManager({ viewer3D: viewer3D, opt: obj });
bosArrowArray.clear();
```

**demo 示例**

| 示例名称     | 示例地址                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| 删除箭头 | <a class="demo-target" onclick="window.open(`${window.engine_demo_uri}/#/engine/regularArrows`)" href="">去体验</a> |

### 实例对象属性说明

| 名称                                 | 使用说明                                                                                          | 默认值                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| arrowParameters                      | 插件运行状态下的参数数据对象                                                                      | 用户可以通过此对象查看生成运行状态的参数 |
| arrowArray                           | mesh 数组对象                                                                                     | 用户可以通过此参数获取所有的 mesh 信息   |
| pathNumb                             | 路径数                                                                                            |                                          |
| totalLength                          | 路径总长度                                                                                        |                                          |
| path                                 | 路径数组，里面包含了路径的详细参数，包括 mesh 做旋转变换所需的参数                                |                                          |
| intervalLength                       | 间隔长度，此参数=箭头的几何长度+间隔空间                                                          |                                          |
| geometricDataSetLength                 | 箭头几何长度                                                                                      |                                          |
| isFlowing                            | 表示箭头是否处于流动状态，布尔类型                                                                |                                          |
| mesh 扩展属性 lockPosUpDate          | 此参数为 true 的时候，将会锁定箭头位置，箭头位置将不会更新以及由位置更新引起的 visible 属性的更新 |                                          |
| mesh.userData.BosArrowExt.enterState | 当箭头以渐进方式入场的时候，此参数标注箭头是已否进入场景中                                        |                                          |
| mesh.pathOrder                       | 表示箭头当前所在的路径序号                                                                        |                                          |
| ...                                  | 其余参数可参照上面参数说明中的属性查看                                                            | ...                                      |

### 完整样例

完整样例

```html
<!DOCTYPE html>
<html>
	<link />
	<head>
		<meta http-equiv="Content-Type" content="text/html;" />
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, user-scalable=no, minimum-scale=1.0, maximum-scale=1.0" />
		<title>盈嘉ENGINE浏览器</title>
	</head>
	<body style="margin: 0px;">
		<div id="viewport" style="width: 100%; height: 100%;"></div>
		<script type="application/javascript" src="http://engine.weigb.com/static/latest/Engine.min.js"></script>
		<script>
			window.Engine = Engine;

			var option = {
				host: "http://engine.weigb.com",
				viewport: "viewport",
			};
			var viewer3D = new Engine.Viewer(option);
			window.viewer3D = viewer3D;
			var dataSetId = "M123"; //
			var projectKey = "1234567"; //研发环境
			viewer3D.addView(dataSetId, projectKey);

			viewer3D.autoResize();
			window.addEventListener("resize", function () {
				viewer3D.autoResize();
			});
		</script>
	</body>
</html>
```


# 设备组装模拟类

位于：Engine. Plugins. Assemble

模拟设备数据集的组装过程。  
支持设备组件的展示，可以自定义展示位置。（与需求中的拆开位置）  
支持设备组件按自定义顺序组装。  
支持设备中几个组件一块儿组装。  
支持自定义组件完成组装后的偏移位置，以便于展示错误的组装位置。

## 结构

该功能由两个类实现，路径生成器类 `lineManager.js` 和组装模拟器类 `assemble.js` 。

-   路径生成器类，生成每个元素由展示的位置到复原的位置的路径。
-   组装模拟器类，控制元素的组装动画开始、播放、暂停等功能。

## 属性

无对外公开属性。

## 构造函数

| 构造函数 | constructor(props)                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| 传参说明 | @param {object} props                                                                                                    |
|          | @param {object} props.viewer - viewer3D                                                                                  |
|          | @param {array} props.cptKeyList - 需要模拟的元素列表（列表顺序即组件组装的顺序）                                         |
|          | @param {object} props.cptKeyList.showPoint - 元素的展示坐标, 示例：{x:100, y:100, z:100}                                 |
|          | @param {object} props.cptKeyList.offset - 元素复原时的偏移量，示例：{x:100, y:100, z:100}，默认不偏移                    |
|          | @param {bool} props.isCustom - 是否要自定义展示坐标和偏移量，缺省值 false                                                |
|          | @param {object} props.overallOffset - 是否数据集整体偏移，默认为不偏移，如果想要实现整体偏移，isCustom 参数必须为 false ｜ |
|          | @param {bool} props.overallOffset.status - 数据集整体偏移是否开启，true 为开启, false 为关闭                               |
|          | @param {object} props.overallOffset.position - 数据集整体偏移的位置，格式为{x: 100000, y: 0, z: 0}                         |
|          | @param {function} props.callbackFunc - 动画完成的回调函数，实现用户的自定义操作                                          |

**构造函数参数：**

| 名称                       | 类型     | 是否必须 | 默认值                                           |
| -------------------------- | -------- | -------- | ------------------------------------------------ |
| props                      |          | 是       | null                                             |
| props.viewer3D             | object   | 是       | null                                             |
| props.cptKeyList           | array    | 是       | null                                             |
| props.cptKeyList.showPoint | object   | 否       | null                                             |
| props.cptKeyList.offset    | object   | 否       |                                                  |
| props.isCustom             | bool     | 否       | false                                            |
| props.overallOffset        | object   | 否       | {status: false, position: {x: 0, y: 0, z: 0}} ｜ |
| props.callbackFunc         | function | 否       | null                                             |

**调用示例：**

```javascript
const keyList = viewer3D.getAllElementsKey(); // 使用数据集的全部元素
const cptKeyList = keyList.map((cptKey, index) => {
	// 自定义元素的展示坐标和偏移坐标
	if (index % 2 === 0) {
		return {
			cptKey: cptKey,
			showPoint: undefined,
			offset: {
				x: 10000,
				y: 10000,
				z: 10000,
			},
		};
	} else {
		return {
			cptKey: cptKey,
			showPoint: {
				x: 5000,
				y: 5000,
				z: 50000,
			},
			offset: {
				x: 1000,
				y: 1000,
				z: 1000,
			},
		};
	}
});
// 默认的展示
let assemble;
assemble = new Engine.Plugins.Assemble({
	viewer3D,
	cptKeyList,
	isCustom: false, // 是否自定义
	overallOffset: {
		// 是否整体偏移
		status: false,
		position: {
			x: 0,
			y: 0,
			z: 0,
		}, // 偏移坐标
	},
	callbackFunc: () => {
		console.log("回调函数");
	},
});

// 整体偏移显示
assemble = new Engine.Plugins.Assemble({
	viewer3D,
	cptKeyList,
	isCustom: false, // 是否自定义
	overallOffset: {
		// 是否整体偏移
		status: true,
		position: {
			x: 0,
			y: 0,
			z: 10000,
		}, // 偏移坐标
	},
	callbackFunc: () => {
		console.log("回调函数");
	},
});

// 用户自定义位置展示
assemble = new Engine.Plugins.Assemble({
	viewer3D,
	cptKeyList,
	isCustom: true, // 是否自定义
	overallOffset: {
		// 是否整体偏移
		status: false,
		position: {
			x: 0,
			y: 0,
			z: 0,
		}, // 偏移坐标
	},
	callbackFunc: () => {
		console.log("回调函数");
	},
});
```

## 方法

### show

| 方法说明 |                          |
| -------- | ------------------------ |
| 方法     | show                     |
| 方法描述 | 拆开数据集元素到展示的位置 |
| 传参说明 | 无                       |
| 返回值   | 无                       |

**调用示例：**

```javascript
assemble.show();
```

### singleAssemble

| 方法说明 |                        |
| -------- | ---------------------- |
| 方法     | singleAssemble         |
| 方法描述 | 组件一个一个的开始组装 |
| 传参说明 | 无                     |
| 返回值   | Promise                |

**调用示例：**

```javascript
assemble.singleAssemble();
```

### assemble

| 方法说明 |                                                                    |
| -------- | ------------------------------------------------------------------ |
| 方法     | assemble                                                           |
| 方法描述 | 可以几个元素一块儿执行组装动画，可以多实例化几个对象，配合完成动画 |
| 传参说明 | 无                                                                 |
| 返回值   | Promise - 返回一个 Promise，以便控制动画执行顺序                   |

**调用示例：**

```javascript
assemble.assemble();
```

**按顺序执行动画示例：**

```javascript
// 获取所需元素
const keyList = viewer3D.getAllElementsKey();
const cptKeyList1 = []; // 第一批元素key
const cptKeyList2 = []; // 第二批元素key
const cptKeyList = keyList.forEach((item, index) => {
	if (index % 2 === 0) {
		cptKeyList1.push({
			cptKey: item,
			showPoint: undefined,
			offset: {
				x: 10000,
				y: 10000,
				z: 10000,
			},
		});
	} else {
		cptKeyList2.push({
			cptKey: item,
			showPoint: undefined,
			offset: {
				x: 10000,
				y: 10000,
				z: 10000,
			},
		});
	}
});
// 第一批动画实例
window.assemble1 = new Engine.Plugins.Assemble({
	viewer3D,
	cptKeyList: cptKeyList1,
	isCustom: false, // 是否自定义
	overallOffset: {
		// 是否整体偏移
		status: false,
		position: {
			x: 0,
			y: 0,
			z: 0,
		}, // 偏移坐标
	},
	callbackFunc: () => {
		console.log("回调函数");
	},
});
// 第二批动画实例
window.assemble2 = new Engine.Plugins.Assemble({
	viewer3D,
	cptKeyList: cptKeyList2,
	isCustom: false, // 是否自定义
	overallOffset: {
		// 是否整体偏移
		status: false,
		position: {
			x: 0,
			y: 0,
			z: 0,
		}, // 偏移坐标
	},
	callbackFunc: () => {
		console.log("回调函数");
	},
});

// 全部展示
window.customShow = () => {
	assemble1.show();
	assemble2.show();
};

// 分批组装
window.assemblyAnimation = async function () {
	try {
		await assemble1.assemble();
		await assemble2.assemble();
	} catch (error) {
		console.log(error);
	}
};

// 元素展示
//customShow()

// 分批组装
// assemblyAnimation()
```

### pause

| 方法说明 |                                          |
| -------- | ---------------------------------------- |
| 方法     | pause                                    |
| 方法描述 | 暂停组装动画，执行 assemble 方法继续播放 |
| 传参说明 | 无                                       |
| 返回值   | 无                                       |

**调用示例：**

```javascript
assemble.pasue();
```

reset

| 方法说明 |              |
| -------- | ------------ |
| 方法     | reset        |
| 方法描述 | 重置当前数据集 |
| 传参说明 | 无           |
| 返回值   | 无           |

**调用示例：**

```javascript
assemble.reset();
```


# 圆孔分析对象

位于 Engine.Plugins.HolesAnalysis

## 类声明

```js
//拿到4个html标签
let elementArray = [
	document.getElementById("value1"),
	document.getElementById("value2"),
	document.getElementById("value3"),
	document.getElementById("value4"),
];

//创建圆孔分析对象
let holesAnalysis = new Engine.Plugins.HolesAnalysis({
	// Engine.Viewer对象
	viewer: viewer3D,
	// 用于标识连接线距离的html标签数组，如果不传，会自动创建
	elements: elementArray,
	// 用于标识圆孔位置的div，如果不传，会自动创建
	holeElement: element,
	// 元素参考面原点的mesh尺寸
	originMeshSize: 1,
	// 元素参考面原点mesh的颜色
	originMeshColor: new Color(0xd400ff),
	// 圆孔mesh的颜色
	holeMeshColor: new Color(0xffff00),
	// 连接线端点的尺寸
	targetMeshSize: 1,
	// 连接线端点的颜色
	targetMeshColor: new Color(0xffff00),
	// 连接线的宽度
	lineWidth: 2,
});
//将该对象添加到场景中
viewer3D.add(holesAnalysis);
```

### 参数

| 名称                    | 说明                               | 类型       | 是否必须 | 示例                |
| ----------------------- | ---------------------------------- | ---------- | -------- | ------------------- |
| options                 | 一个有以下参数的对象               | Object     | 否       | {}                  |
| options.viewer          | Engine.Viewer 对象                  | String     | 是       |                     |
| options.elements        | 用于标识连接线距离的 html 标签数组 | Array      | 否       |                     |
| options.holeElement     | 用于标识圆孔位置的 div             | domElement | 否       |                     |
| options.originMeshSize  | 元素参考面原点的 mesh 尺寸         | Number     | 否       | 1                   |
| options.originMeshColor | 元素参考面原点 mesh 的颜色         | Number     | 否       | new Color(0xd400ff) |
| options.holeMeshColor   | 圆孔 mesh 的颜色                   | Number     | 否       | new Color(0xffff00) |
| options.targetMeshSize  | 连接线端点的尺寸                   | Number     | 否       | 1                   |
| options.targetMeshColor | 连接线端点的颜色                   | Number     | 否       | new Color(0xffff00) |
| options.lineWidth       | 连接线的宽度                       | Number     | 否       | 2                   |

## 属性

## 方法

### getMiddlePosition

根据圆孔 key 返回 4 条连接线的中心点距离

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔key返回4条连接线的中心点距离
 * @param {String} key 圆孔的key
 * @return {Array<Vector3>}
 * @returns
 */
holesAnalysis.getMiddlePosition("M1610094394632_420452_0");
```

### getDistance

根据圆孔 key 返回 4 条连接线的长度

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔key返回4条连接线的长度
 *
 * @param {String} key 圆孔的key
 * @return {Array<Number>} 4条连接线的距离数组
 * @memberof HolesAnalysis
 */
holesAnalysis.getDistance("M1610094394632_420452_0");
```

### getOrigin

获取该元素的构架参考面原点

| 名称         | 说明       | 类型   | 是否必须 | 示例                    |
| ------------ | ---------- | ------ | -------- | ----------------------- |
| elementId | 元素的 key | String | 是       | "M1610094394632_420452" |

```js
/**
 * 获取该元素的构架参考面原点
 * @param {String} elementId 元素的key
 * @returns {Array<Vector3>} 两个对角的元素参考面原点坐标诸城的数组
 */
holesAnalysis.getOrigin("M1610094394632_420452");
```

### showOriginMesh

显示或隐藏代表元素参考面起点的 mesh

| 名称         | 说明                           | 类型    | 是否必须 | 示例                    |
| ------------ | ------------------------------ | ------- | -------- | ----------------------- |
| elementId | 元素的 key                     | String  | 是       | "M1610094394632_420452" |
| value        | 如果为 true 则显示，false 隐藏 | boolean | 否       | true                    |

```js
/**
 * 显示或隐藏代表元素参考面起点的mesh
 * @param {String} elementId 元素的key
 * @param {boolean} [value=true] 如果为true则显示，false隐藏
 * @memberof HolesAnalysis
 */
holesAnalysis.showOriginMesh("M1610094394632_420452", true);
```

### getHoleKeys

获取所有圆孔的 key

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |

```js
/**
 * 获取所有圆孔的key
 * @returns {Array<String>}
 */
holesAnalysis.getHoleKeys();
```

### getHoleInfo

根据圆孔的 key 获取该圆孔的信息

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔的key获取该圆孔的信息
 *
 * @param {String} key 圆孔的key
 * @return {*}
 * @memberof HolesAnalysis
 */
holesAnalysis.getHoleInfo("M1610094394632_420452_0");
```

### getHoleCenter

根据圆孔 key 返回圆孔的中心点坐标

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔key返回圆孔的中心点坐标
 * @param {String} key
 * @returns {Vector3}
 * @memberof HolesAnalysis
 */
holesAnalysis.getHoleCenter("M1610094394632_420452_0");
```

### showHoleByKey

通过圆孔的 key，显示或者隐藏圆孔

| 名称  | 说明                           | 类型    | 是否必须 | 示例                      |
| ----- | ------------------------------ | ------- | -------- | ------------------------- |
| key   | 圆孔的 key                     | String  | 是       | "M1610094394632_420452_0" |
| value | 如果为 true 则显示，false 隐藏 | boolean | 否       | true                      |

```js
/**
 * 通过圆孔的key，显示或者隐藏圆孔
 *
 * @param {String} key 圆孔的key
 * @param {boolean} [value=true] true:显示该圆孔，false: 隐藏该圆孔
 * @return {*}
 * @memberof HolesAnalysis
 */
holesAnalysis.showHoleByKey("M1610094394632_420452_0", true);
```

### removeHoleByKey

根据圆孔的 key,从内存中移除圆孔 mesh

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔的key,从内存中移除圆孔mesh
 * @param {String} key 圆孔的key
 * @returns
 */
holesAnalysis.removeHoleByKey("M1610094394632_420452_0");
```

### showAllHoles

显示或隐藏所有的圆孔

| 名称  | 说明                           | 类型    | 是否必须 | 示例 |
| ----- | ------------------------------ | ------- | -------- | ---- |
| value | 如果为 true 则显示，false 隐藏 | boolean | 否       | true |

```js
/**
 * 显示或隐藏所有的圆孔
 *
 * @param {boolean} [value=true] true: 显示所有的圆孔，false隐藏
 * @memberof HolesAnalysis
 */
holesAnalysis.showAllHoles(true);
```

### removeAllHoles

从内存中移除移除所有的圆孔

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |

```js
/**
 * 从内存中移除移除所有的圆孔
 *
 * @memberof HolesAnalysis
 */
holesAnalysis.removeAllHoles();
```

### showLineByKey

显示或隐藏圆孔 key 对应的连接线

| 名称  | 说明                           | 类型    | 是否必须 | 示例                      |
| ----- | ------------------------------ | ------- | -------- | ------------------------- |
| key   | 圆孔的 key                     | String  | 是       | "M1610094394632_420452_0" |
| value | 如果为 true 则显示，false 隐藏 | boolean | 否       | true                      |

```js
/**
 * 显示或隐藏圆孔key对应的连接线
 *
 * @param {String} key 圆孔的key
 * @param {boolean} [value=true] 如果为true则显示连接线，否则隐藏
 * @return {*}
 * @memberof HolesAnalysis
 */
holesAnalysis.showLineByKey("M1610094394632_420452_0", true);
```

### removeLineByKey

根据圆孔 key 从内存中移除对应的连接线

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据圆孔key从内存中移除对应的连接线
 *
 * @param {String} key 圆孔的key
 * @return {void}
 * @memberof HolesAnalysis
 */
holesAnalysis.removeLineByKey("M1610094394632_420452_0");
```

### showHoleObjectByKey

根据 key,显示或隐藏当前圆孔的所有对象

| 名称  | 说明                           | 类型    | 是否必须 | 示例                      |
| ----- | ------------------------------ | ------- | -------- | ------------------------- |
| key   | 圆孔的 key                     | String  | 是       | "M1610094394632_420452_0" |
| value | 如果为 true 则显示，false 隐藏 | boolean | 否       | true                      |

```js
/**
 * 根据key,显示或隐藏当前圆孔的所有对象
 * @param {String} key 圆孔的key
 * @param {Boolean} [value = true] 如果为true则显示连接线，否则隐藏
 */
holesAnalysis.showHoleObjectByKey("M1610094394632_420452_0");
```

### removeHoloObjectByKey

根据 key,从内存中移除当前圆孔组件

| 名称 | 说明       | 类型   | 是否必须 | 示例                      |
| ---- | ---------- | ------ | -------- | ------------------------- |
| key  | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |

```js
/**
 * 根据key,从内存中移除当前圆孔组件
 * @param {String} key 圆孔的key
 */
holesAnalysis.removeHoloObjectByKey("M1610094394632_420452_0");
```

### removeAllHoloObjects

移除所有的圆孔组件对象

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |

```js
/**
 * 从内存中移除所有的圆孔组件对象
 */
holesAnalysis.removeAllHoloObjects();
```

### updateLineWidthByKey

根据圆孔 key，更新对应的连接线的宽度

| 名称      | 说明       | 类型   | 是否必须 | 示例                      |
| --------- | ---------- | ------ | -------- | ------------------------- |
| key       | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |
| lineWidth | 线宽       | Number | 是       | 2.0                       |

```js
//设置连接线的线宽为2像素
holesAnalysis.updateLineWidthByKey("M1610094394632_420452_0", 2.0);
```

### updateLineColorByKey

根据圆孔 key，更新对应的连接线的颜色

| 名称  | 说明       | 类型   | 是否必须 | 示例                      |
| ----- | ---------- | ------ | -------- | ------------------------- |
| key   | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |
| color | 颜色       | Color  | 是       | new Color(0xf7219f)       |

```js
//设置连接线的线宽为2像素
holesAnalysis.updateLineColorByKey("M1610094394632_420452_0", new Color(0xf7219f));
```

### updateHoleColorByKey

根据圆孔 key，更新对应的圆孔的颜色

| 名称  | 说明       | 类型   | 是否必须 | 示例                      |
| ----- | ---------- | ------ | -------- | ------------------------- |
| key   | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |
| color | 颜色       | Color  | 是       | new Color(0xf7219f)       |

```js
//设置连接线的线宽为2像素
holesAnalysis.updateHoleColorByKey("M1610094394632_420452_0", new Color(0xf7219f));
```

### updateOriginMeshSizeByElementId

根据圆孔 key，更新元素参考面原点 mesh 的尺寸

| 名称 | 说明       | 类型   | 是否必须 | 示例                    |
| ---- | ---------- | ------ | -------- | ----------------------- |
| key  | 元素的 key | String | 是       | "M1610094394632_420452" |
| size | 尺寸       | Number | 是       | 1                       |

```js
//设将原点的尺寸设置为原来的2倍
holesAnalysis.updateOriginMeshSizeByElementId("M1610094394632_420452", 2.0);
```

### updateOriginMeshColorByElementId

根据圆孔 key，更新元素参考面原点 mesh 的颜色

| 名称  | 说明       | 类型   | 是否必须 | 示例                      |
| ----- | ---------- | ------ | -------- | ------------------------- |
| key   | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |
| color | 颜色       | Color  | 是       | new Color(0xf7219f)       |

```js
//设置该元素参考面原点的颜色为new Color(0xf7219f)
holesAnalysis.updateOriginMeshColorByElementId("M1610094394632_420452_0", new Color(0xf7219f));
```

### updateTargetMeshColorByKey

根据圆孔 key，更新端点 mesh 的颜色

| 名称  | 说明       | 类型   | 是否必须 | 示例                      |
| ----- | ---------- | ------ | -------- | ------------------------- |
| key   | 圆孔的 key | String | 是       | "M1610094394632_420452_0" |
| color | 颜色       | Color  | 是       | new Color(0xf7219f)       |

```js
holesAnalysis.updateTargetMeshColorByKey("M1610094394632_420452_0", new Color(0xf7219f));
```

### updateTargetMeshSizeByKey

根据圆孔 key，更新端点 mesh 的尺寸

| 名称 | 说明     | 类型   | 是否必须 | 示例                    |
| ---- | -------- | ------ | -------- | ----------------------- |
| key  | 圆孔 key | String | 是       | "M1610094394632_420452" |
| size | 尺寸     | Number | 是       | 1                       |

```js
//设将端点的尺寸设置为原来的2倍
holesAnalysis.updateTargetMeshSizeByKey("M1610094394632_420452_0", 2.0);
```


# 投影灯光对象

位于: Engine.ProjectorLight

## 类声明

表示一个具体的投影灯光对象，继承自 Object3DCollection

### 参数

| 名称                  | 说明                                               | 类型                    | 是否必须 | 示例                                                       |
| --------------------- | -------------------------------------------------- | ----------------------- | -------- | ---------------------------------------------------------- |
| options               | 一个有以下参数的对象                               | Object                  | 是       | {}                                                         |
| options.viewer        | 场景初始化的 Viewer 对象                           | Viewer                  | 是       |                                                            |
| options.intensity     | 投影颜色亮度                                       | Number                  | 否       | 1.0                                                        |
| options.enabledShadow | 是否开启阴影                                       | Boolean                 | 否       | true                                                       |
| options.shadowBias    | 阴影的深度偏移值                                   | Number                  | 否       | 15                                                         |
| options.near          | 投影相机的近裁剪面                                 | Number                  | 否       | 100                                                        |
| options.map           | 需要投影的纹理对象，可以是普通纹理也可以是视频纹理 | Texture 或 VideoTexture | 是       | textureLoaderObject.load("../../../textures/aaa.jpg")      |
| options.alphaMap      | 需要投影的透明贴图，可以是普通纹理也可以是视频纹理 | Texture 或 VideoTexture | 是       | textureLoaderObject.load("../../../textures/alphaMap.png") |
| options.target        | 投影看向的目标点坐标                               | Vector3                 | 否       | new THREE.Vector3(0, 0, 0)                                 |
| options.fov           | 相机的张角                                         | Number                  | 否       | 45                                                         |
| options.aspect        | 相机的横纵比                                       | Number                  | 否       | 1.0                                                        |
| options.distance      | 相机的投影距离（远裁剪面）                         | Number                  | 否       | 1000                                                       |
| options.color         | 投影的混合颜色                                     | Color                   | 否       | new THREE.Color(0xffffff)                                  |

### 实例

```js
//创建一个投影灯光对象
let projectorLight = new Engine.ProjectorLight({
	//场景初始化的Viewer对象
	viewer: viewer3D,
	//需要投影的纹理对象，可以是普通纹理也可以是视频纹理
	map: Engine.textureLoaderObject.load("../../../textures/aaa.jpg"),
	//相机的透明贴图，可以是普通纹理也可以是视频纹理
	alphaMap: Engine.textureLoaderObject.load("../../../textures/alphaMap.png"),
	//投影看向的目标点坐标
	target: new THREE.Vector3(-12000, -5000, 0),
	//相机的张角
	fov: 45,
	//相机的横纵比
	aspect: 1.0,
	//相机的投影距离（远裁剪面）
	distance: 6700,
	//投影的混合颜色
	color: new THREE.Color(0xffffff),
	//投影颜色的亮度
	intensity: 1.0,
	//开启阴影遮挡
	enabledShadow: true,
	//阴影的偏移值
	shadowBias: 15,
});

//将投影灯光对象添加到投影灯光集合下
viewer3D.addToRootScene(projectorLight);
```

## 属性

### map

```js
/**
 * 需要投影的纹理对象，可以是普通纹理也可以是视频纹理
 * @type Texture
 * @memberOf ProjectorLight.prototype
 */
```

### alphaMap

```js
/**
 * 相机的透明贴图，可以是普通纹理也可以是视频纹理
 * @type Texture
 * @memberOf ProjectorLight.prototype
 */
```

### target

```js
/**
 * 投影看向的目标点坐标
 * @type Vector3
 * @memberOf ProjectorLight.prototype
 */
```

### fov

```js
/**
 * 相机的张角
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

### aspect

```js
/**
 * 相机的横纵比
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

### distance

```js
/**
 * 相机的投影距离（远裁剪面）
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

### color

```js
/**
 * 投影的混合颜色
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

### intensity

```js
/**
 * 投影颜色的亮度
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

### enabledShadow

```js
/**
 * 是否开启阴影遮挡
 * @type Boolean
 * @memberOf ProjectorLight.prototype
 */
```

### shadowBias

```js
/**
 * 阴影的偏移值
 * @type Number
 * @memberOf ProjectorLight.prototype
 */
```

## 方法

### getView

获取当前投影相机的时间参数

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

```js
//创建投影对象
let projectorLight = new Engine.ProjectorLight({
	viewer: viewer3D,
	//需要投影的纹理
	map: texture,
	//alpha贴图
	alphaMap: Engine.textureLoaderObject.load("../../../textures/alphaMap.png"),
});

//将投影灯光对象添加到投影灯光集合下
viewer3D.addToRootScene(projectorLight);

/**
 * 获取当前投影相机的视角参数
 * @return {Object}
 * */
let view = projectorLight2.getView();
console.log(view); //打印当前的相机参数
```


# 投影灯光的辅助线对象

位于 Engine.ProjectorHelper

## 类声明

投影灯光的辅助线对象，对投影灯光对象属性的部分更改，会同步更新该辅助线对象，继承于 LineSegments

### 参数

| 名称           | 说明         | 类型           | 是否必须 | 示例 |
| -------------- | ------------ | -------------- | -------- | ---- |
| projectorLight | 投影灯光对象 | ProjectorLight | 是       | null |

```js
//创建投影灯光对象
let projectorLight2 = new Engine.ProjectorLight({
	viewer: viewer3D,
	map: texture,
	alphaMap: Engine.textureLoaderObject.load("../../../textures/alphaMap.png"),
	target: new THREE.Vector3(-12000, -5000, 0),
	fov: 45,
	alpha: 0.5,
	aspect: 1.0,
	distance: 6700,
	color: new THREE.Color(0xffffff),
});
//设置投影灯光坐标
projectorLight2.position.set(-12000, -5000, 12000);
//将投影灯光对象场景中
viewer3D.addToRootScene(projectorLight2);

//创建投影灯光的辅助线对象
const helper2 = new Engine.ProjectorHelper(projectorLight2);
//将该辅助对象添加至场景中
viewer3D.addToRootScene(helper2);
```


# 视频管理器的配置类

位于：Engine.Plugins.VideoManagerConfig

## 实例化

```javascript
var config = new Engine.Plugins.VideoManagerConfig();
```

## 属性

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

# 视频管理器类

位于：Engine.Plugins.VideoManager

## 实例化

```javascript
 let videoManagerConfig = new Engine.Plugins.VideoManagerConfig();
videoManagerConfig.viewer = viewer3D;
//构造视频管理器
let videoManager = new Engine.Plugins.VideoManager(videoManagerConfig);
```

## 属性

## 方法

### addVideo

添加单个视频对象

| 名称      | 说明             | 类型    | 是否必须 | 示例  |
| --------- | ---------------- | ------- | ---- | ----- |
| video | 视频对象 | Engine.Plugins.Video | 是   | new Engine.Plugins.Video(new Engine.Plugins.VideoConfig()) |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
    /**
 * 添加单个视频对象
 * @function addVideo
 * @param {Video} video 视频对象,见ENGINE.Plugins.Video
 * @return {void}
 */
let video = new Engine.Plugins.Video(new Engine.Plugins.VideoConfig());
videoManager.addVideo(video);
```

### addVideos

添加多个视频对象

| 名称     | 说明     | 类型    | 是否必须 | 示例                                                         |
|--------|--------|-------| ---- |------------------------------------------------------------|
| videos | 视频对象数组 | array | 是   | [new Engine.Plugins.Video(new Engine.Plugins.VideoConfig())] |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
    /**
 * 添加多个视频对象
 * @function addVideos
 * @param {Array} videos 由多个视频对象组成的数组
 * @return {void}
 */
let video = new Engine.Plugins.Video(new Engine.Plugins.VideoConfig());
videoManager.addVideos([video]);
```

### getVideoById

根据ID获取视频对象

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| id   | 视频对象ID | string | 是    | "123" |

| 返回值说明  | 类型   | 示例     |
| ----------- | ------ | -------- |
| 视频对象 id | Engine.Plugins.Video |  |

调用方式：

```javascript

/**
 * 根据ID获取视频对象
 * @function getVideoById
 * @param {String} id 视频对象ID
 * @returns {Video} 视频对象
 */

let video = videoManager.getVideoById("123");
```

### getVideos

获取管理器内所有的视频对象

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明  | 类型    | 示例     |
| ----------- |-------| -------- |
| 由多个视频对象组成的数组 | array |  |

调用方式：

```javascript

/**
 * 获取管理器内所有的视频对象
 * @function getVideos
 * @returns {Array} 由多个视频对象组成的数组
 */

let videos = videoManager.getVideos();
```

### hideVideoById

根据ID隐藏视频对象

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| id   | 视频对象ID | string | 是    | "123" |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 根据ID隐藏视频对象
 * @function hideVideoById
 * @param {String} id 视频对象ID
 * @return {void}
 */

videoManager.hideVideoById("123");
```

### showVideoById

根据ID显示视频对象

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| id   | 视频对象ID | string | 是    | "123" |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 根据ID显示视频对象
 * @function showVideoById
 * @param {String} id 视频对象ID
 * @return {void}
 */

videoManager.showVideoById("123");
```

### removeVideoById

根据ID移除视频对象

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| id   | 视频对象ID | string | 是    | "123" |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 根据ID移除视频对象
 * @function removeVideoById
 * @param {String} id 视频对象ID
 * @return {void}
 */

videoManager.removeVideoById("123");
```

### flyToVideoById

根据ID飞跃到视频对象

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| id   | 视频对象ID | string | 是    | "123" |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 根据ID飞跃到视频对象
 * @function flyToVideoById
 * @param {String} id 视频对象ID
 * @return {void}
 */

videoManager.flyToVideoById("123");
```

### clear

清空管理器内所有视频对象

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 清空管理器内所有视频对象
 * @function clear
 * @return {void}
 */

videoManager.clear();
```

# 视频对象的配置类

位于：Engine.Plugins.VideoConfig

## 实例化

```javascript
var config = new Engine.Plugins.VideoConfig();
```

## 属性

### src

```javascript
       /**
 * 视频路径
 * @var {String} src
 */
```

### isPlaneOn

```javascript
        /*
         * 是否开启平面投射，默认为true。
         * @var {Boolean} isPlaneOn
         */
```

### plane

```javascript
      /**
 * 平面投射设置，包含投射距离与正反面投射设置，例{distance:10，side：0}。其中，距离单位与场景设置单位一致。side可取值为0：单面正面；1：单面反面；2：双面，默认值为0。
 * @var {Object} plane
 */
```

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

### camera

```javascript

/**
 * 投射视频的相机参数设置，包括相机位置、方向、水平视角范围、垂直视角范围。例如：{position: {x: 6000,y:-3600,z:500},direction:{x: 0.48, y: -0.64, z: -0.6},horizontalFov:Math.PI/2,verticalFov:Math.PI/3}。其中，位置为世界坐标系，视角范围单位为弧度。
 * @var {Object} camera
 */
```

### distance

```javascript
      /**
 * 设置距离 默认3000
 * @var {Number} distance
 */
```

### mute

```javascript
        /**
 * 设置视频是否静音播放，默认值为“false”
 * @var {Boolean} mute
 */
```

### loop

```javascript
        /**
 * 设置视频是否循环播放，默认值为“true”。
 * @var {Object} loop
 */
```

### callback

```javascript
/**
 * 视频加载完毕的回调函数
 * @var {Function} callback
 */
```

# 视频对象类

位于：Engine.Plugins.Video

## 实例化

```javascript
 let videoConfig = new Engine.Plugins.VideoConfig();
let video = new Engine.Plugins.Video(videoConfig);
```

## 属性

## 方法

### getId

获取视频对象ID

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型     | 示例    |
|-------|--------|-------|
| id    | string | "abc" |

调用方式：

```javascript
    /**
 * 获取视频对象ID
 * @function getId
 * @return {String} 视频对象ID
 */
let id = video.getId();
```

### getCamera

获取投射视频的相机参数设置

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型     | 示例    |
|-------|--------|-------|
| 投射视频的相机参数设置    | Object | {"position": {x: 0,y: 0,z: 0},"direction": {x:0,y:0,z:1}},"horizontalFov": 0.6,"verticalFov": 0.3}|

调用方式：

```javascript
    /**
 * 获取投射视频的相机参数设置
 * @function getCamera
 * @return {Object} 投射视频的相机参数设置，包括相机位置、方向、水平视角范围、垂直视角范围。
 */
let camera = video.getCamera();
```

### setCamera

设置投射视频的相机参数

| 名称 | 说明 | 类型     | 是否必须 | 示例 |
| ---- | ---- |--------|------| ---- |
| camera   | 投射视频的相机参数设置 | Object | 是    ||
| camera.position   | 相机位置 | Object | 是    | {x: 1000,y:1000,z:1000} |
| camera.direction   | 相机方向 | Object | 是    |{x: 0.5, y: 0.5, z: 0}|
| camera.horizontalFov   | 水平视角范围 | string | 是    | Math.PI/2 |
| camera.verticalFov   | 垂直视角范围 | string | 是    | Math.PI/2 |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 设置投射视频的相机参数
 * @function setCamera
 * @param {Object} camera    投射视频的相机参数设置
 * @param {Object} camera.position 相机位置，为世界坐标系，例{x: 1000,y:1000,z:1000}
 * @param {Object} camera.direction 相机方向，例{x: 0.5, y: 0.5, z: 0}
 * @param {Number} camera.horizontalFov 水平视角范围，弧度单位，例Math.PI/2
 * @param {Number} camera.verticalFov 垂直视角范围，弧度单位，例Math.PI/3
 * @return {void}
 */

video.setCamera({
    "position": {
        x: 2000,
        y: 0,
        z: 0
    },
    "direction": new THREE.Vector3(-1, -1, 0),
    "horizontalFov": Math.PI * 0.211,
    "verticalFov": Math.PI * 0.12
});
```

### getSrc

获取视频路径

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型     | 示例        |
|-------|--------|-----------|
| 视频路径    | string | "123.mp4" |

调用方式：

```javascript
    /**
 * 获取视频路径
 * @function getSrc
 * @return {String} 视频路径
 */
let src = video.getSrc();
```

### setSrc

设置视频路径

| 名称 | 说明 | 类型     | 是否必须 | 示例        |
| ---- | ---- |--------|------|-----------|
| src   | 视频路径 | string | 是    | "123.mp4" |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript


/**
 * 设置视频路径
 * @function setSrc
 * @param {String} src 视频路径
 * @return {void}
 */

video.setSrc("123.mp4");
```

### getPlane

获取平面投射的参数

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型     | 示例        |
|-------|--------|-----------|
| 平面投射参数    | Object | {"distance": 2000,"side": 0}|

调用方式：

```javascript
   /**
 * 获取平面投射的参数
 * @function getPlane
 * @return {Object} 平面投射参数，包含投射距离与正反面投射设置。
 */
let plane = video.getPlane();
```

### setPlane

设置平面投射的参数

| 名称 | 说明 | 类型     | 是否必须 | 示例        |
| ---- | ---- |--------|------|-----------|
| plane   | 平面投射设置 | Object | 是    | "123.mp4" |
| plane.distance   | 投射距离 | Number | 是    | 2000      |
| plane.side   | 正反面投射设置 | Number | 是    | 0         |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript


/**
 * 设置平面投射的参数
 * @function setPlane
 * @param {Object} plane 平面投射设置
 * @param {Number} plane.distance 投射距离，与场景设置单位一致
 * @param {Number} plane.side 正反面投射设置，可取值为 0：单面正面；1：单面反面；2：双面，默认值为0
 * @return {void}
 */

video.setPlane({
    "distance": 2000,
    "side": 0
});
```

### play

播放视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 播放视频
 * @function play
 * @return {void}
 */

video.play();
```

### pause

暂停视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 暂停视频
 * @function pause
 * @return {void}
 */

video.pause();
```

### mute

视频静音

| 名称  | 说明 | 类型     | 是否必须 | 示例   |
|-----| ---- |--------|------|------|
| isEnabled   | 是否将视频静音 | Boolean | 是    | true |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 视频静音
 * @function mute
 * @param {Boolean} isEnabled 是否将视频静音，默认为"false"
 * @return {void}
 */

video.mute(true);
```

### loop

是否开启循环播放

| 名称  | 说明 | 类型     | 是否必须 | 示例   |
|-----| ---- |--------|------|------|
| isEnabled   | 是否循环播放视频 | Boolean | 是    | true |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 是否开启循环播放
 * @function loop
 * @param {Boolean} isEnabled 是否循环播放视频，默认为"true"
 * @return {void}
 */

video.loop(true);
```

### update

视频更新

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 视频更新
 * @function update
 * @return {void}
 */

video.update();
```

### show

显示视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 显示视频
 * @function show
 * @return {void}
 */

video.show();
```

### hide

隐藏视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 隐藏视频
 * @function hide
 * @return {void}
 */

video.hide();
```

### destroy

销毁视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 销毁视频
 * @function destroy
 * @return {void}
 */
video.destroy();
```

### flyTo

飞跃到视频

| 名称  | 说明 | 类型     | 是否必须 | 示例 |
|-----| ---- |--------|-----| ---- |
| 无   |  |  |     |  |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 飞跃到视频
 * @function flyTo
 * @return {void}
 */

video.flyTo();
```

### followLive

直播视频时间轴设置

| 名称  | 说明 | 类型     | 是否必须 | 示例   |
|-----| ---- |--------|------|------|
| time   | 时间轴 | Number | 否    | 2000 |

| 返回值说明 | 类型   | 示例     |
|-------| ------ | -------- |
| 无     |  |  |

调用方式：

```javascript

/**
 * 直播视频时间轴设置
 * @function followLive
 * @param {Number} time 时间轴，默认当前时间+2000毫秒
 * @return {void}
 */

video.followLive(1000);
```


# Map 配置项

位于：Engine.Plugins.TileMap.MapConfig。基于 Tile 类

## 实例化：

```js
let mapConfig = new Engine.Plugins.TileMap.MapConfig();
```

## 属性

### basePoint

数据集与地图对齐与旋转的基准点，为数据集中的世界坐标位置，如{x: 5000,y: -3500}

### unitScale

单位缩放系数，1 为米，1000 为毫米。默认采用数据集单位

### maxLevel

地图服务请求的最大层级，默认值 18。当设置值超出地图服务支持的层级范围时，设置无效

### modelAltitude

数据集零零标高对应的海拔，默认为 0，单位为米

### modelPosition

数据集基准点对应的经纬度，第一个元素为经度（东经为正，西经为负），第二个元素为维度（北纬为正，南纬为负），如 [121.4962140700, 31.1784349300]

### modelRotationZ

数据集旋转值，以逆时针旋转为正，单位为弧度

### opacity

影像的不透明度，取值范围[0,1]

### sectionable

地图是否参与剖切，默认为“false”,创建 map 后不可更改。

### viewer

Viewer3D 对象，必填项

## 方法


# 地图管理类 Map

位于：Engine.Plugins.TileMap.Map 继承自 Tile 类，更多方法查看 Tile 类

## 实例化

| 名称      | 类型                            | 描述       |
| --------- | ------------------------------- | ---------- |
| mapConfig | Engine.Plugins.TileMap.MapConfig | Map 配置项 |

```js
//构造平面地图管理类
new Engine.Plugins.TileMap.Map(mapConfig);
```

## 方法

### setMapSource

设置地图资源

| 名称             | 说明                                                                          | 类型        | 是否必须 | 示例                              |
| ---------------- | ----------------------------------------------------------------------------- | ----------- | -------- | --------------------------------- |
| source           | 地图资源配置对象                                                              | 对象 Object | 是       | {url:"http://t0.tianditu.gov.cn"} |
| source.url       | 地图资源服务链接                                                              | String      | 是       | "http://t0.tianditu.gov.cn"       |
| source.credit    | 版权协议信息                                                                  | String      | 否       | "Tianditu"                        |
| source.text      | 当 credit 为 Common.Credit.Custom 时生效，协议链接的显示文本                  | String      | 否       | ""                                |
| source.link      | 当 credit 为 Common.Credit.Custom 时生效，协议链接                            | String      | 否       | ""                                |
| source.copyright | 当 credit 为 Common.Credit.Custom 时生效，版权信息的描述文本                  | String      | 否       | ""                                |
| source.provider  | 地图瓦片切分方式，可选“GoogleTile”、“TMS”、“BingMap”、“Tianditu”、“Tencent”。 | String      | 否       | ""                                |
| source.key       | 地图资源对应的 key                                                            | String      | 否       | ""                                |

```js
let map = new Engine.Plugins.TileMap.Map(mapConfig);
// 设置地图类型为天地图的影像底图，天地图key可在http://lbs.tianditu.gov.cn/server/MapService.html申请
map.setMapSource({
	url: "http://t0.tianditu.gov.cn/img_w/wmts?tk=39d358c825ec7e59142958656c0a6864",
	// url: 'http://t0.tianditu.gov.cn/ter_w/wmts?tk=39d358c825ec7e59142958656c0a6864',
	provider: "Tianditu",
	credit: "Tianditu",
});
```

### addMap

增加新的影像数据

| 名称                      | 说明                                                   | 类型        | 是否必须 | 示例                              |
| ------------------------- | ------------------------------------------------------ | ----------- | -------- | --------------------------------- |
| source                    | 影像数据配置对象                                       | 对象 Object | 是       | {url:"http://t0.tianditu.gov.cn"} |
| source.url                | 地图资源的 url                                         | String      | 是       | {"http://t0.tianditu.gov.cn"}     |
| source.provider           | 地图资源的协议                                         | String      | 否       | ""                                |
| source.hasTileMapResource | 是否存在配置文件等，QGIS 工具切出的影像需要设置为 true | Boolean     | 否       | false                             |

| 返回值说明  | 类型   | 示例   |
| ----------- | ------ | ------ |
| 影像图层 id | String | "adsd" |

```js
map.addMap({
	url: "http://t0.tianditu.gov.cn",
});
```

### getMaxLevel

获取当前设置的地图服务请求的最大层级

| 返回值说明         | 类型   | 示例 |
| ------------------ | ------ | ---- |
| level 标签缩放层级 | Number | 18   |

```js
let maxLevel = map.getMaxLevel();
```

### removeMap

移除叠加的地图影像

| 名称  | 说明        | 类型   | 是否必须 | 示例  |
| ----- | ----------- | ------ | -------- | ----- |
| layer | 影像图层 id | String | 是       | "saS" |

```js
map.removeMap();
```

### getMapSource

获取地图资源

| 返回值说明   | 类型 | 示例 |
| ------------ | ---- | ---- |
| 地图资源对象 | 对象 | { }  |

```js
map.getMapSource();
```

### lngLatToWorldPosition

经纬度坐标转换为空间坐标

| 名称     | 说明                                                | 类型          | 是否必须 | 示例                  |
| -------- | --------------------------------------------------- | ------------- | -------- | --------------------- |
| lngLat   | 经纬度坐标数组,第一位为经度，第二位为纬度           | 数组 Array    | 是       | [116.40,,39.89]       |
| callback | 回调函数 ,方法的参数同返回值。 无回调函数时直接返回 | 方法 function | 否       | function (position){} |

| 返回值说明 | 类型 | 示例           |
| ---------- | ---- | -------------- |
| 三维坐标点 | 对象 | { x:1,y:1,z:1} |

```js
let position = map.lngLatToWorldPosition([116.4, , 39.89]);
```

### worldPositionToLngLat

空间坐标转换为经纬度坐标

| 名称          | 说明       | 类型 | 是否必须 | 示例           |
| ------------- | ---------- | ---- | -------- | -------------- |
| worldPosition | 三维坐标点 | 对象 | 是       | { x:1,y:1,z:1} |

| 返回值说明     | 类型 | 示例            |
| -------------- | ---- | --------------- |
| 经纬度坐标数组 | 数组 | [116.40,,39.89] |

```js
let coord = map.worldPositionToLngLat({
	x: 1,
	y: 1,
	z: 1,
});
```


# 平面地球管理

位于：Engine.Plugins.TileMap.Tile

## 实例化:

| 名称      | 类型                            | 描述       |
| --------- | ------------------------------- | ---------- |
| mapConfig | Engine.Plugins.TileMap.MapConfig | Map 配置项 |

```js
new Engine.Plugins.Tile.Map(mapConfig);
```

## 属性

## 方法

### setDataSetRotationZ

设置数据集旋转值

| 名称   | 说明                                     | 类型   | 是否必须 | 示例 |
| ------ | ---------------------------------------- | ------ | -------- | ---- |
| radian | 数据集旋转值，以逆时针旋转为正，单位为弧度 | number | 是       | 1.5  |

```js
tile.setDataSetRotationZ(1.5);
```

### getDataSetRotationZ

获取数据集旋转值

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 数据集旋转值 | Number | 1.5  |

```js
tile.getDataSetRotationZ();
```

## setDataSetAltitude

设置数据集海拔位置

| 名称     | 说明                             | 类型   | 是否必须 | 示例 |
| -------- | -------------------------------- | ------ | -------- | ---- |
| altitude | 数据集零零标高对应的海拔，单位为米 | number | 是       | 1.5  |

```js
tile.setDataSetAltitude(1.5);
```

### getDataSetAltitude

获取数据集海拔位置

| 返回值说明 | 类型   | 示例 |
| ---------- | ------ | ---- |
| 数据集旋转值 | Number | 1.5  |

```js
tile.getDataSetAltitude();
```

## setDataSetPosition

设置数据集基准点对应的经纬度

| 名称     | 说明                                   | 类型  | 是否必须 | 示例     |
| -------- | -------------------------------------- | ----- | -------- | -------- |
| position | 经纬度坐标，坐标系跟随地图资源的坐标系 | array | 是       | [119,39] |

```js
tile.setDataSetPosition([119, 39]);
```

### getDataSetPosition

获取数据集基准点对应的经纬度

| 返回值说明 | 类型  | 示例     |
| ---------- | ----- | -------- |
| 经纬度坐标 | Array | [119,39] |

```js
tile.getDataSetPosition();
```

### getBasePoint

获取数据集基准点

| 返回值说明 | 类型   | 示例         |
| ---------- | ------ | ------------ |
| 数据集基准点 | Object | {x: 0, y: 0} |

```js
tile.getBasePoint();
```

### setBasePoint

设置数据集基准点

| 名称      | 说明                         | 类型             | 是否必须 | 示例                                      |
| --------- | ---------------------------- | ---------------- | -------- | ----------------------------------------- |
| basePoint | 数据集与地图对齐与旋转的基准点 | Vector3 或 Array | 是       | new THREE.Vector3(100,100,0)或[100,100,0] |

```js
tile.setBasePoint([1000, 1000]);
```

### setOpacity

设置影像的不透明度

| 名称    | 说明                            | 类型   | 是否必须 | 示例 |
| ------- | ------------------------------- | ------ | -------- | ---- |
| opacity | 影像的不透明度，取值范围为[0,1] | number | 是       | 0.5  |

```js
tile.setOpacity(0.5);
```

### getOpacity

获取影像的不透明度

| 返回值说明     | 类型   | 示例 |
| -------------- | ------ | ---- |
| 影像的不透明度 | Number | 0.5  |

```js
tile.getOpacity();
```

### show

显示地图

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| null       | null | null |

```js
tile.show();
```

### hide

隐藏地图

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| null       | null | null |

```js
tile.hide();
```

### destroy

销毁地图

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| null       | null | null |

```js
tile.destroy();
```

### addRoad

增加路网

| 返回值说明 | 类型         | 示例 |
| ---------- | ------------ | ---- |
| 路网图层   | TextureLayer | null |

```js
let roadLayer = tile.addRoad();
```

### removeRoad

移除路网

| 名称 | 说明     | 类型         | 是否必须 | 示例 |
| ---- | -------- | ------------ | -------- | ---- |
| road | 路网图层 | TextureLayer | 是       | null |

```js
removeRoad.removeRoad(roadLayer);
```

### addEventListener

新增监听事件

| 名称     | 说明         | 类型     | 是否必须 | 示例             |
| -------- | ------------ | -------- | -------- | ---------------- |
| event    | 地图监听事件 | MapEvent | 是       | MapEvent.Created |
| callback | 回调函数     | Function | 是       | function(){}     |

```js
tile.addEventListener(MapEvent.Created, () => {
	//console.log("aaa)
});
```

### removeEventListener

移除监听事件

| 名称     | 说明         | 类型     | 是否必须 | 示例             |
| -------- | ------------ | -------- | -------- | ---------------- |
| event    | 地图监听事件 | MapEvent | 是       | MapEvent.Created |
| callback | 回调函数     | Function | 是       | function(){}     |

```js
tile.removeEventListener(MapEvent.Created, () => {
	//console.log("aaa)
});
```

### getMapStyle

获取地图的滤镜样式

| 返回值说明     | 类型   | 示例 |
| -------------- | ------ | ---- |
| 地图的滤镜样式 | Object | null |

```js
tile.getMapStyle();
```

### setMapStyle

设置地图的滤镜样式

| 名称                | 说明                                                               | 类型                | 是否必须 | 示例 |
| ------------------- | ------------------------------------------------------------------ | ------------------- | -------- | ---- |
| mapStyle            | 地图滤镜样式对象                                                   | 对象 Object         | 是       |      |
| mapStyle.template   | 图片滤镜样式                                                       | MapStyle.ImageStyle | 是       | "    |
| mapStyle.color      | 自定义滤镜颜色,当 template 为 Common.ImageStyle.CustomColor 时必填 | Engine.Color         | 否       | ""   |
| mapStyle.brightness | 亮度, 取值范围[-1, 1]                                              | Number              | 否       | 0    |
| mapStyle.contrast   | 对比度,取值范围[-1, 1]                                             | Number              | 否       | 0    |
| mapStyle.saturation | 饱和度 ,取值范围[-1, 1]                                            | String              | 否       | 0    |

```js
tile.setMapStyle({
	template: Engine.Plugins.TileMap.MapStyle.DarkBlue,
	brightness: 1,
});
```

### restoreMapStyle

恢复地图默认显示样式

```js
tile.restoreMapStyle();
```


# 影像地图效果选项 MapStyle

影像地图效果选项, 包含多种内置的着色效果

## 属性

### MapStyle.DarkBlue

深蓝效果

### MapStyle.DarkGreen

墨绿效果

### MapStyle.CustomColor

CustomColor



# 元素吸附对象

位于: scene.adsorbControl (默认已经初始化完成)

## 类声明

用于完成数据集元素或者外部元素的吸附控制器

### 参数

| 名称                            | 说明                 | 类型   | 是否必须 | 示例               |
| ------------------------------- | -------------------- | ------ | -------- | ------------------ |
| scene                           | 主场景对象           | Scene  | 是       | viewer3D.rootScene |
| options                         | 一个有以下参数的对象 | Object | 否       | {}                 |
| options.innerCollisionThreshold | 默认的碰撞阈值       | Number | 否       | 500                |

## 属性

## 方法

### setSelectedObjectByComponentId

| 名称 | 说明                       | 类型   | 是否必须 | 示例       |
| ---- | -------------------------- | ------ | -------- | ---------- |
| id   | 将当前的元素设置为选中对象 | String | 是       | "M1324234" |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

```js
//获取吸附控制器对象
let adsorbControl = viewer3D.adsorbControl;
adsorbControl.setSelectedObjectByComponentId("M1324234)
```

### setSelectedObjectByCollection

| 名称                      | 说明                   | 类型               | 是否必须 | 示例 |
| ------------------------- | ---------------------- | ------------------ | -------- | ---- |
| options                   | 一个有以下参数的对象   | Object             | 是       | {}   |
| options.updateBoundingBox | 是否更新该集合的包围盒 | Boolean            | 否       | true |
| options.collection        | 外部元素               | Object3DCollection | 是       | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

```js
//获取吸附控制器对象
let adsorbControl = viewer3D.adsorbControl;
let externalObjectConverter = new ENGINE.ExternalObjectConverter("http://alpha.weigb.com", "enginealpha");
externalObjectConverter.getExternalObjectByDataSetKey("M1601286559828").then((object) => {
	object.scale.set(10, 10, 10);
	object.updateMatrixWorld(true);
	scene.addObject(object);

	viewer3D.translateComponentByKey(object, undefined, undefined, {
		isAdsorb: true,
	});
	currentTransformKey = "M1601286559828";
});
```

### removeTargetObjectByIds

| 名称 | 说明                           | 类型          | 是否必须 | 示例              |
| ---- | ------------------------------ | ------------- | -------- | ----------------- |
| ids  | 内部元素或者外部元素的 id 数组 | Array<String> | 是       | ["M1601286559828] |

```js
let adsorbControl = viewer3D.adsorbControl;
adsorbControl.removeTargetObjectByIds(["M1601286559828])
```

### setAdsorbNormal

| 名称      | 说明                                                                             | 类型   | 是否必须 | 示例             |
| --------- | -------------------------------------------------------------------------------- | ------ | -------- | ---------------- |
| targetId  | 要吸附的目标元素的 id                                                            | String | 是       | "M1601286559828" |
| options   | 一个有以下参数的对象                                                             | Object | 是       | {}               |
| options.x | 平面法线的 x 分量，当该分量为正时，吸附平面的法向量为[1, 0, 0]，反之为[-1, 0, 0] | Number | 否       | null             |
| options.y | 平面法线的 y 分量，当该分量为正时，吸附平面的法向量为[0, 1, 0]，反之为[0, -1, 0] | Number | 否       | null             |
| options.z | 平面法线的 z 分量，当该分量为正时，吸附平面的法向量为[0, 0, 1]，反之为[0, 0, -1] | Number | 否       | null             |

**实例** 通过传入 id 数组将多个元素添加为被吸附对象，id 可以为元素的 componentId，也可以为外部元素的 dataSetId

```js
//获取吸附控制器对象
let adsorbControl = viewer3D.adsorbControl;

//开启吸附功能
adsorbControl.enabled = true;

//通过传入id数组将多个元素添加为被吸附对象，id可以为元素的componentId，也可以为外部元素的dataSetId
adsorbControl.addTargetObjectByIds([
	{
		//该元素的ComponentId
		componentId: "M1601286135625_234936",
		//判断包围盒碰撞吸附的阈值，默认为500
		collisionThreshold: 500,
		//是否创建面高亮对象，该对象会在吸附时，高亮显示吸附面
		createHighLightMesh: true,
	},
	{
		componentId: "M1601286135625_241831",
		collisionThreshold: 500,
		createHighLightMesh: true,
	},
]);

//将当前对象设置为选中对象，操作方式为translate
adsorbControl.setSelectedObjectByComponentId(e.intersectInfo.selectedObjectId, Engine.TransformMode.translate);
//为该对象添加平移控件
viewer3D.translateComponentByKey(e.intersectInfo.selectedObjectId);
```

**实例** 将外部元素添加为当前选中对象

```js
//获取吸附控制器对象
let adsorbControl = viewer3D.rootScene.adsorbControl;

//开启吸附功能
adsorbControl.enabled = true;

//给外部元素添加平移控件
viewer3D.translateComponentByKey(object);
//将外部元素设置为当前选中对象
adsorbControl.setSelectedObjectByCollection({
	collection: object,
});
```

**实例** 直接将当前选中对象快捷吸附到指定元素的指定平面上\*\*

```js
//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(1, 0, 0)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	x: 1,
});

//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(-1, 0, 0)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	x: -1,
});

//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(0, 1, 0)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	y: 1,
});

//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(0, -1, 0)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	y: -1,
});

//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(0, 0, 1)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	z: 1,
});

//将当前选中对象吸附到componentId为"M1601286135625_234936"的元素的包围盒法向量为(0, 0, -1)的平面上
adsorbControl.setAdsorbNormal("M1601286135625_234936", {
	z: -1,
});
```

**实例** 结束当前吸附\*\*

```js
//结束吸附，并指定是否重置回之前的状态，这里为false，不重置
adsorbControl.endAdsorb(false);
```

**html 案例代码**

```html
<!DOCTYPE html>
<html>
	<link />

	<head>
		<meta http-equiv="Content-Type" content="text/html;" />
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, user-scalable=no, minimum-scale=1.0, maximum-scale=1.0" />
		<title>元素吸附</title>
	</head>

	<body style="margin: 0px">
		<div id="viewport" style="width: 100%; height: 100%"></div>

		<script type="module">
			import * as Engine from "../../index.js";
			import { GUI } from "./../js/dat.gui.module.js";
			window.Engine = Engine;
			window.THREE = Engine.THREE;
			var token = "";
			var option = {
				host: "http://engine.weigb.com",
				viewport: "viewport",
			}; //生产环境

			Engine.GlobalData.ContinueRender = true;
			var viewer3D = new Engine.Viewer(option);

			let scene = viewer3D.rootScene;
			let adsorbControl = viewer3D.adsorbControl;

			const axesHelper = new THREE.AxesHelper(5000);
			scene.addObject(axesHelper);

			viewer3D.addView("M1584527812438", "w4769212f67e423d83ce9cc1c09a82e9");

			//初始化吸附控件(只需要初始化一次)
			viewer3D.initAdsorbControl();
			//开启吸附功能
			viewer3D.enableAdsorbControl(true);

			let currentTransformKey = undefined;

			viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_CLICK_PICK, (e) => {
				//获取吸附功能的开启状态
				if (!viewer3D.getAdsorbControlEnableState()) {
					return;
				}

				if (!Engine.defined(e.intersectInfo)) {
					viewer3D.cancelTransformComponent();
					currentTransformKey = undefined;

					return;
				}

				let selectedObjectId = e.intersectInfo.selectedObjectId;

				if (adsorbControl.targetObjectsMap.has(selectedObjectId)) {
					return;
				}
				//保留当前选中对象的id
				currentTransformKey = selectedObjectId;

				//将当前对象设置为选中对象，操作方式为translate
				viewer3D.translateComponentByKey(selectedObjectId, undefined, undefined, {
					isAdsorb: true,
				});
			});

			viewer3D.autoResize();
			viewer3D.registerDataSetEventListener(Engine.EVENTS.ON_LOAD_COMPLETE, function (event) {
				adsorbControl.addTargetObjectByIds([
					{
						//元素的id
						componentId: "M1584527812438_234936",
						//判定为吸附的距离阈值
						collisionThreshold: 500,
						//是否创建高亮面
						createHighLightMesh: true,
					},
					{
						componentId: "M1584527812438_241831",
						collisionThreshold: 500,
						createHighLightMesh: true,
					},
				]);
			});

			const gui = new GUI();

			let params = {
				开启吸附: true,
				设置为被吸附: cancelTransform,
				快捷吸附: adsorb,
				添加外部元素: addCarDataSet,
				结束吸附: endAdsorb,
				切换为平移: setTranslate,
				切换为旋转: setRotate,
			};

			gui.add(params, "开启吸附").onChange((value) => {
				viewer3D.enableAdsorbControl(value);
			});

			gui.add(params, "设置为被吸附");
			gui.add(params, "快捷吸附");
			gui.add(params, "添加外部元素");
			gui.add(params, "结束吸附");
			gui.add(params, "切换为平移");
			gui.add(params, "切换为旋转");

			function cancelTransform() {
				if (!Engine.defined(currentTransformKey)) {
					return;
				}

				if (adsorbControl.targetAABB) {
					adsorbControl.targetAABB.resetTranslate();
				}

				adsorbControl.addTargetObjectByIds([
					{
						componentId: adsorbControl.selectedObjectId,
						collisionThreshold: 500,
						createHighLightMesh: true,
					},
				]);

				viewer3D.cancelTransformComponent();
				currentTransformKey = undefined;
			}

			function adsorb() {
				//将当前选中对象吸附到id为M1584527812438_234936的元素包围盒上，面法线为z=1
				adsorbControl.setAdsorbNormal("M1584527812438_234936", {
					z: 1,
				});
			}

			let externalObjectConverter = new Engine.ExternalObjectConverter(
				"http://engine-alpha.weigb.com",
				"enginealpha"
			);
			function addCarDataSet() {
				externalObjectConverter.getExternalObjectByDataSetKey("M1601286559828").then((object) => {
					object.scale.set(10, 10, 10);
					object.updateMatrixWorld(true);
					scene.addObject(object);

					viewer3D.translateComponentByKey(object, undefined, undefined, {
						isAdsorb: true,
					});
					currentTransformKey = "M1601286559828";
				});
			}

			function endAdsorb() {
				//结束吸附，并指定是否重置回之前的状态，这里为false，不重置
				adsorbControl.endAdsorb(false);
			}

			function setTranslate() {
				if (!Engine.defined(currentTransformKey)) {
					return;
				}
				viewer3D.translateComponentByKey(currentTransformKey, undefined, undefined, {
					isAdsorb: true,
				});
			}

			function setRotate() {
				if (!Engine.defined(currentTransformKey)) {
					return;
				}
				viewer3D.rotateComponentByKey(currentTransformKey, undefined, undefined, {
					isAdsorb: true,
				});
			}
		</script>
	</body>
</html>
```


# 样条曲线类

继承自 MeshLine 位于：Engine.Geometry.SplineCurve

## 实例化

| 名称   | 说明                       | 类型          | 是否必须 | 示例                                                 |
| ------ | -------------------------- | ------------- | -------- | ---------------------------------------------------- |
| points | 构成曲线的点，数量至少为 2 | 数组 Array    | 是       | [{ "x": 0,"y": 0,"z": 0},{"x": 0,"y": 4000,"z": 0},] |
| color  | 线条颜色，默认 #21a7e5     | Engine.Color   | false    | new Engine.Color(1,0,0)                               |
| width  | 线条宽度 ，默认 1          | 数字 Number   | 否       | 1000                                                 |
| style  | 线条样式，                 | 对象 Object   | 否       | 1000                                                 |
| type   | 曲线类型                   | 字符串 String | 否       | "spline"                                             |

```javascript
let points = [
	{
		x: 0,
		y: 0,
		z: 0,
	},
	{
		x: 0,
		y: 4000,
		z: 0,
	},
];
let color = new Engine.Color(255, 52, 0, 1.0);
let width = 40;
let style = {
	lineType: "Continuous",
	lineStyle: null,
};
let splineCurve = new Engine.Geometry.SplineCurve(points, color, width, style);
```

## 属性

## 方法

### setColor

设置曲线的颜色

| 名称  | 说明   | 类型                 | 是否必须 | 示例                       |
| ----- | ------ | -------------------- | -------- | -------------------------- |
| color | 颜色值 | 颜色对象 Engine.Color | 是       | new Engine.Color("#00ff00") |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置水面的颜色
 * @function setColor
 * @param {Engine.Color} color 曲线颜色
 * @return {void}
 */
splineCurve.setColor(new Engine.Color("#00ff00"));
```

### getColor

获取曲线颜色

| 返回值说明 | 类型                 | 示例              |
| ---------- | -------------------- | ----------------- |
| 曲线颜色   | 颜色对象 Engine.Color | {r:1,g:1,b:1,a:1} |

调用方式：

```javascript
/**
 * 获取曲线的颜色
 * @function  getColor
 * @return {Color} 曲线颜色
 */
splineCurve.getColor();
```

### getWidth

获取曲线宽度

| 返回值说明 | 类型        | 示例 |
| ---------- | ----------- | ---- |
| 曲线宽度   | 数字 Number | 123  |

调用方式：

```javascript
/**
 * 获取曲线宽度
 * @function getWidth
 * @returns {Number} 曲线宽度
 */
splineCurve.getWidth();
```

### setWidth

设置曲线宽度

| 名称  | 说明     | 类型        | 是否必须 | 示例 |
| ----- | -------- | ----------- | -------- | ---- |
| width | 曲线宽度 | 数字 Number | 是       | 1000 |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线宽度
 * @function setWidth
 * @param {Number} width 曲线宽度
 * @return {void}
 */
splineCurve.setWidth(1000);
```

### getStyle

获取曲线样式

| 返回值说明 | 类型        | 示例                                         |
| ---------- | ----------- | -------------------------------------------- |
| 曲线样式   | Object 对象 | {"lineType": "Continuous","lineStyle": null} |

调用方式：

```javascript
/**
 * 获取曲线样式
 * @function getStyle
 * @returns {Object} 曲线样式
 */
splineCurve.getStyle();
```

### setStyle

设置曲线样式

| 名称  | 说明     | 类型        | 是否必须 | 示例                                         |
| ----- | -------- | ----------- | -------- | -------------------------------------------- |
| style | 曲线样式 | 对象 Object | 是       | {"lineType": "Continuous","lineStyle": null} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线样式
 * @function setStyle
 * @param {Object} style 曲线样式(实线：{"lineType": "Continuous","lineStyle": null}，虚线： {"lineType": "Dashed","lineStyle": {"dashLength": 100,"gapLength": 100}})
 * @return {void}
 */
splineCurve.setStyle({
	lineType: "Continuous",
	lineStyle: null,
});
```

### getType

获取曲线类型

| 返回值说明 | 类型          | 示例                 |
| ---------- | ------------- | -------------------- |
| 曲线类型   | 字符串 String | “spline”或“polyline” |

调用方式：

```javascript
/**
 * 获取曲线类型
 * @function getType
 * @returns {String} 曲线类型 （样条线为"spline"，折线为"polyline"）
 */
splineCurve.getType();
```

### setType

设置曲线类型

| 名称 | 说明     | 类型          | 是否必须 | 示例     |
| ---- | -------- | ------------- | -------- | -------- |
| type | 曲线类型 | 字符串 String | 是       | “spline” |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置曲线类型
 * @function setType
 * @param {String} type 曲线类型 （样条线为"spline"，折线为"polyline"）
 * @return {void}
 */
splineCurve.setType("trail");
```

### setMap

设置贴图

| 名称                        | 说明                           | 类型           | 是否必须 | 示例         |
| --------------------------- | ------------------------------ | -------------- | -------- | ------------ |
| options                     | 参数                           | 对象 Object    | 是       | {}}          |
| options.src                 | 贴图路径                       | 字符串 String  | 是       | "./123.jpg"  |
| options.scale               | 缩放比例，默认为 1             | 数字 Number    | 否       | 1            |
| options.offset              | 贴图偏移，默认为 0             | 数字 Number    | 0        |
| options.enableColorOverride | 是否允许颜色覆盖，默认为 false | 布尔值 Boolean | true     |
| callback                    | 贴图加载成功回调函数           | 函数 Function  | 否       | function(){} |
| onError                     | 贴图加载失败的回调函数         | 函数 Function  | 否       | function(){} |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置贴图
 * @function setMap
 * @param {Object}  options 参数
 * @param {String}  options.src 贴图路径,必填
 * @param {Number}  options.scale 缩放比例，默认为1
 * @param {Number}  options.offset 贴图偏移，默认为0
 * @param {Boolean} options.enableColorOverride 是否允许颜色覆盖，默认为false
 * @param {Function} callback 贴图加载成功回调函数
 * @param {Function} onError 贴图加载失败的回调函数
 * @return {void}
 */
splineCurve.setMap({
	src: "./123.jpg",
	// 允许颜色覆盖
	enableColorOverride: false,
});
```

### highlight

高亮曲线

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 高亮曲线
 * @function highlight
 * @returns {void}
 */
splineCurve.highlight();
```

### cancelHighlight

取消高亮

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 取消高亮
 * @function cancelHighlight
 * @return {void}
 */
splineCurve.cancelHighlight();
```

### getWidthType

获取宽度类型

| 返回值说明 | 类型          | 示例                          |
| ---------- | ------------- | ----------------------------- |
| 宽度类型   | 字符串 String | “DisplayWidth”或“ActualWidth” |

调用方式：

```javascript
/**
 * 获取宽度类型
 * @function getWidthType
 * @returns {String} type 宽度类型，"DisplayWidth"为显示宽度，单位为pixel，"ActualWidth"为实际宽度，单位跟随场景单位。
 */
splineCurve.getWidthType();
```

### setWidthType

设置宽度类型

| 名称 | 说明     | 类型          | 是否必须 | 示例          |
| ---- | -------- | ------------- | -------- | ------------- |
| type | 宽度类型 | 字符串 String | 是       | “ActualWidth” |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 设置宽度类型
 * @function setWidthType
 * @returns {String} type 宽度类型，"DisplayWidth"为显示宽度，单位为pixel，"ActualWidth"为实际宽度，单位跟随场景单位。
 */
splineCurve.setWidthType("DisplayWidth");
```

### show

显示

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 显示
 * @function show
 * @return {void}
 */
splineCurve.show();
```

### hide

隐藏

| 名称 | 说明 | 类型 | 是否必须 | 示例 |
| ---- | ---- | ---- | -------- | ---- |
| 无   | null | null | null     | null |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 隐藏
 * @function hide
 * @return {void}
 */
splineCurve.hide();
```

### getPointByLength

获取曲线上某距离处的点坐标

| 名称   | 说明 | 类型        | 是否必须 | 示例 |
| ------ | ---- | ----------- | -------- | ---- |
| length | 长度 | 数字 Number | 是       | 100  |

| 返回值说明 | 类型        | 示例           |
| ---------- | ----------- | -------------- |
| 点对象     | 对象 Object | {x:1,y:1,z:1}} |

调用方式：

```javascript
/**
 * 获取曲线上某距离处的点坐标
 * @function getPointByLength
 * @param {Number} length 长度 （当length<0或length>curve.length时，返回为空）
 * @returns {Object} 点对象
 */
splineCurve.getPointByLength(100);
```

### getPointByParameter

获取曲线上某比例处的点坐标

| 名称      | 说明     | 类型        | 是否必须 | 示例 |
| --------- | -------- | ----------- | -------- | ---- |
| parameter | 曲线比例 | 数字 Number | 是       | 0.5  |

| 返回值说明 | 类型        | 示例           |
| ---------- | ----------- | -------------- |
| 点对象     | 对象 Object | {x:1,y:1,z:1}} |

调用方式：

```javascript
/**
 * 获取曲线上某比例处的点坐标
 * @function getPointByParameter
 * @param {Number} parameter 曲线比例，取值范围[0,1] （当parameter<0或parameter>1时，返回为空）
 * @returns {Object} 点对象
 */
splineCurve.getPointByParameter(0.1);
```

### getTangentByLength

获取曲线上某距离处的切向量

| 名称   | 说明 | 类型        | 是否必须 | 示例 |
| ------ | ---- | ----------- | -------- | ---- |
| length | 长度 | 数字 Number | 是       | 100  |

| 返回值说明 | 类型        | 示例           |
| ---------- | ----------- | -------------- |
| 点对象     | 对象 Object | {x:1,y:1,z:1}} |

调用方式：

```javascript
/**
 * 获取曲线上某距离处的切向量
 * @function getTangentByLength
 * @param {Number} length 长度 （当length<0或length>curve.length时，返回为空）
 * @returns {Object} 切向量
 */
splineCurve.getTangentByLength(100);
```

### getTangentByParameter

获取曲线上某比例处的切向量

| 名称      | 说明     | 类型        | 是否必须 | 示例 |
| --------- | -------- | ----------- | -------- | ---- |
| parameter | 曲线比例 | 数字 Number | 是       | 0.5  |

| 返回值说明 | 类型        | 示例           |
| ---------- | ----------- | -------------- |
| 点对象     | 对象 Object | {x:1,y:1,z:1}} |

调用方式：

```javascript
/**
 * 获取曲线上某比例处的切向量
 * @function getTangentByParameter
 * @param {Number} parameter 曲线比例，取值范围[0,1] （当parameter<0或parameter>1时，返回为空）
 * @returns {Object} 切向量
 */
splineCurve.getTangentByParameter(0.5);
```

### stretch

拉伸曲线

| 名称      | 说明                                                               | 类型        | 是否必须 | 示例 |
| --------- | ------------------------------------------------------------------ | ----------- | -------- | ---- |
| intensity | 向上拉伸强度，默认值为 0.5                                         | 数字 Number | 是       | 0.5  |
| parameter | 两点之间线段的拉伸位置，默认值为 0.5，取值范围(0,1),越小越靠近起点 | 数字 Number | 是       | 0.5  |

| 返回值说明 | 类型 | 示例 |
| ---------- | ---- | ---- |
| 无         | null | null |

调用方式：

```javascript
/**
 * 拉伸曲线
 * @function stretch
 * @param {Number} intensity 向上拉伸强度，默认值为0.5
 * @param {Number} parameter 两点之间线段的拉伸位置，默认值为0.5，取值范围(0,1),越小越靠近起点
 * @return {void}
 */
splineCurve.stretch(0.5, 0.5);
```


# 三维标签管理类配置项

位于：Engine.Plugins.Marker.Marker3DManagerConfig

## 实例化

```javascript
var config = new Engine.Plugins.Marker.Marker3DManagerConfig();
```

## 属性

### viewer

```javascript
/**
 * Viewer对象
 * @property {Object}  viewer
 */
```

# 三维标签管理类

位于：Engine.Plugins.Marker.Marker3DManager

## 实例化

```javascript
var config = new Engine.Plugins.Marker.Marker3DManagerConfig();
var manager = new Engine.Plugins.Marker.Marker3DManager(config);
```

## 属性

## 方法

### destroy

销毁三维标签管理器

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
/**
 * 销毁三维标签管理器
 * @function destroy
 * @return {void}
 */
var manager = new Engine.Plugins.Marker.Marker3DManager(config);
manager.destroy();
```

### addItem

添加单个三维标签

| 名称   | 说明     | 类型                    | 是否必须 | 示例                        |
|------|--------|-----------------------|------|---------------------------|
| item | 三维标签对象 | Engine.Marker.Marker3D | 是    | new Engine.Marker.Marker3D |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 添加单个三维标签
 * @function addItem
 * @param item {Plugins.Marker.Marker3D} 三维标签对象
 */
let config = new Engine.Marker.Marker3DConfig();
let marker3D = new Engine.Marker.Marker3D(config);
manager.addItem(marker3D);
```

### addItems

添加多个三维标签

| 名称    | 说明       | 类型    | 是否必须 | 示例  |
|-------|----------|-------|------|-----|
| items | 三维标签对象数组 | Array | 是    | []  |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 添加多个三维标签
 * @function addItems
 * @param items {Array} 由多个三维标签对象组成的数组
 */
let config = new Engine.Marker.Marker3DConfig();
let marker3D = new Engine.Marker.Marker3D(config);
manager.addItems([marker3D]);
```

### getAllItems

获取全部的三维标签对象

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型    | 示例  |
|----------------|-------|-----|
| 由多个三维标签对象组成的数组 | Array | []  |

调用方式：

```javascript
    /**
 * 获取全部的三维标签对象
 * @function getAllItems
 * @returns {Array} 由多个三维标签对象组成的数组
 */
let items = manager.getAllItems();
```

### getItemById

根据ID获取三维标签对象

| 名称  | 说明   | 类型     | 是否必须 | 示例     |
|-----|------|--------|------|--------|
| id  | 标签id | string | 是    | "a123" |

| 返回值说明       | 类型     | 示例  |
|-------------|--------|-----|
| 三维标签对象 | Object | Engine.Marker.Marker3D  |

调用方式：

```javascript
    /**
 * 根据ID获取三维标签对象
 * @function getItemById
 * @returns {Object} 三维标签对象
 */
let item = manager.getItemById("123");
```

### hideAllItems

隐藏全部三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 隐藏全部三维标签
 * @function hideAllItems
 * @return {void}
 */
manager.hideAllItems();
```

### showAllItems

显示全部三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 显示全部三维标签
 * @function showAllItems
 * @return{void}
 */
manager.showAllItems();
```

### hideItemsByIds

根据ID数组隐藏三维标签对象

| 名称  | 说明   | 类型    | 是否必须 | 示例       |
|-----|------|-------|------|----------|
| ids  | 由多个三维标签ID组成的数组 | array | 是    | ["a123"] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 根据ID数组隐藏三维标签对象
 * @function hideItemsByIds
 * @param {String[]} ids  由多个三维标签ID组成的数组
 * @return{void}
 */
manager.hideItemsByIds(["123"]);
```

### showItemsById

根据ID数组显示三维标签对象

| 名称  | 说明   | 类型    | 是否必须 | 示例       |
|-----|------|-------|------|----------|
| ids  | 由多个三维标签ID组成的数组 | array | 是    | ["a123"] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 根据ID数组显示三维标签对象
 * @function showItemsById
 * @param {Array} ids  由多个三维标签ID组成的数组
 * @return{void}
 */
manager.showItemsById(["123"]);
```

### removeItemsById

根据ID数组移除三维标签对象

| 名称  | 说明   | 类型    | 是否必须 | 示例       |
|-----|------|-------|------|----------|
| ids  | 由多个三维标签ID组成的数组 | array | 是    | ["a123"] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 根据ID数组移除三维标签对象
 * @function removeItemsById
 * @param  {Array} ids 由多个三维标签ID组成的数组
 * @return{void}
 */
manager.removeItemsById(["123"]);
```

### clear

清空全部三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 清空全部三维标签
 * @function clear
 */
var manager = new Engine.Plugins.Marker.Marker3DManager(config);
manager.clear();
```

### update

更新容器内的三维标签对象

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
/**
 * 更新容器内的三维标签对象
 * @function update
 * @return {void}
 */
var manager = new Engine.Plugins.Marker.Marker3DManager(config);
manager.update();
```

# 三维标签配置类

位于：Engine.Plugins.Marker.Marker3DConfig

## 实例化

```javascript
var config = new Engine.Plugins.Marker.Marker3DConfig();
```

## 属性

### id

```javascript
/**
 * 三维标签id,默认随机生成
 * @var {string} id
 */
```

### color

```javascript
        /**
 * 三维标签面颜色
 * @var {Engine.Color} color
 */
```

### wireframeColor

```javascript
        /**
 * 三维标签线框颜色
 * @var {Engine.Color} color
 */
```

### position

```javascript
/**
 * 三维标签位置，默认{x:0,y:0,z:0}
 * @property {Object}
 */
```

### moveDuration

```javascript
/**
 * 悬浮动画循环一次的时间，以毫秒为单位,默认1000
 * @var {Number} moveDuration
 */
```

### moveDirection

```javascript
 /**
 * 悬浮动画运动方向，默认{x: 0,y: 0,z: 1}
 * @var {Object} moveDirection
 */
```

### moveDistance

```javascript
        /**
 * 悬浮动画运动距离，单位和场景保持一致。
 * @var {Number} moveDistance
 */
```

### rotationAxis

```javascript
/**
 * 旋转动画旋转轴。默认{x: 0,y: 0,z: 1}
 * @var {Object} rotationAxis
 */
```

### rotationAngle

```javascript
        /**
 * 旋转动画旋转范围，弧度制。默认0-2π。[0,Math.PI * 2]
 * @var {Array} rotationAngle
 */
```

### rotationDuration

```javascript
        /**
 * 旋转动画循环一次的时间，以毫秒为单位。默认1000
 * @var {Number} rotationDuration
 */
```

### rotationReciprocate

```javascript
        /**
 * 旋转动画是否往复运动,默认false
 * @var {Boole} rotationReciprocate
 */
```

### entity

```javascript
 /**
 * 三维标签实体
 * @var {object3D} entity
 */
```

### scale

```javascript
        /**
 * 三维标签缩放比例，默认为1，
 * @var {Number} scale
 */
```

### onClick

```javascript
        /**
 * 三维标签click事件回调，
 * @var {function} onClick
 */
```

### onHover

```javascript
        /**
 * 三维标签hover事件回调，
 * @var {function} onHover
 */
```

# 三维标签类

位于：Engine.Plugins.Marker.Marker3D

## 实例化

```javascript
var config = new Engine.Plugins.Marker.Marker3DConfig();
let mark = new Engine.Marker.Marker3D(config)
```

## 属性

## 方法

### getEntity

获取三维标签实体

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例  |
|----------------|-----------------|-----|
| 三维标签实体对象 | BaseMarker3D的子类 |   |

调用方式：

```javascript
    /**
 * 获取三维标签实体
 * @function getEntity
 * @returns {BaseMarker3D} 三维标签实体对象
 */
let entity = mark.getEntity();
```

### getId

获取三维标签对象ID

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例     |
|----------------|-----------------|--------|
| 三维标签对象ID | String | "s123" |

调用方式：

```javascript
    /**
 * 获取三维标签对象ID
 * @function getId
 * @returns {String} 三维标签对象ID
 */
let id = mark.getId();
```

### getMoveDuration

获取三维标签悬浮动画循环一次的时间

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例   |
|----------------|-----------------|------|
| 三维标签悬浮动画循环一次的时间 | Number | 1000 |

调用方式：

```javascript
    /**
 * 获取三维标签悬浮动画循环一次的时间
 * @function getMoveDuration
 * @returns {Number} 三维标签悬浮动画循环一次的时间
 */
let moveDuration = mark.getMoveDuration();
```

### setMoveDuration

设置三维标签悬浮动画循环一次的时间

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| duration   | 三维标签悬浮动画循环一次的时间 | Number | 是    | 2000 |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签悬浮动画循环一次的时间，单位为毫秒
 * @function setMoveDuration
 * @param {Number} duration 三维标签悬浮动画循环一次的时间
 * @return {void}
 */
mark.setMoveDuration(1000);
```

### getMoveDistance

获取三维标签悬浮动画移动距离

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例   |
|----------------|-----------------|------|
| 三维标签悬浮动画移动距离 | Number | 1000 |

调用方式：

```javascript
    /**
 * 获取三维标签悬浮动画移动距离，单位和场景单位一致
 * @function getMoveDistance
 * @return {Number}  三维标签悬浮动画移动距离
 */
let moveDistance = mark.getMoveDistance();
```

### setMoveDistance

设置三维标签悬浮动画移动距离

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| distance   | 三维标签悬浮动画移动距离 | Number | 是    | 2000 |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签悬浮动画移动距离，单位和场景单位一致
 * @function setMoveDistance
 * @param {Number} distance 三维标签悬浮动画移动距离
 * @return {void}
 */
mark.setMoveDistance(2000);
```

### getMoveDirection

获取三维标签悬浮运动方向

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例            |
|----------------|-----------------|---------------|
| 运动方向 | Object | {x:0,y:0,z:1} |

调用方式：

```javascript
    /**
 * 获取三维标签悬浮运动方向
 * @function getMoveDirection
 * @returns {Object} 运动方向
 */
let moveDirection = mark.getMoveDirection();
```

### setMoveDirection

设置三维标签悬浮动画运动方向

| 名称  | 说明   | 类型           | 是否必须 | 示例                    |
|-----|------|--------------|------|-----------------------|
| direction   | 运动方向 | Object或Array | 是    | {x:0,y:0,z:1}或[0,0,1] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
   /**
 * 设置三维标签悬浮动画运动方向
 * @function setMoveDirection
 * @param {Object||Array} direction 运动方向
 * @return {void}
 */
mark.setMoveDirection({
    x: 0,
    y: 0,
    z: 1
});
```

### getPosition

获取三维标签位置

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例                  |
|----------------|-----------------|---------------------|
| 三维标签位置 | Object | {x:100,y:100,z:100} |

调用方式：

```javascript
    /**
 * 获取三维标签位置
 * @function getPosition
 * @returns {Object} 三维标签位置
 */
let position = mark.getPosition();
```

### setPosition

设置三维标签悬浮动画循环一次的时间

| 名称  | 说明   | 类型        | 是否必须 | 示例                                |
|-----|------|-----------|------|-----------------------------------|
| position   | 三维标签位置 | Object或数组 | 是    | {x:100,y:100,z:100}或[200,200,200] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签位置
 * @function setPosition
 * @param {Object||Array} position 三维标签位置
 * @return {void}
 */
mark.setPosition({
    x: 100,
    y: 100,
    z: 100
});
```

### getRotationAxis

获取三维标签旋转动画旋转轴

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例   |
|----------------|-----------------|------|
| 旋转轴 | Object | {x:0,y:0,z:1} |

调用方式：

```javascript
    /**
 * 获取三维标签旋转动画旋转轴
 * @function getRotationAxis
 * @returns {Object} 旋转轴
 */
let axis = mark.getRotationAxis();
```

### setRotationAxis

设置三维标签旋转动画旋转轴

| 名称  | 说明   | 类型           | 是否必须 | 示例   |
|-----|------|--------------|------|------|
| axis   | 旋转轴 | Object或Array | 是    | {x:0,y:0,z:1}或[0,0,1] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签旋转动画旋转轴
 * @function setRotationAxis
 * @param {Object} axis 旋转轴
 * @return {void}
 */
mark.setRotationAxis({
    x: 0,
    y: 0,
    z: 1
});
```

### getRotationAngle

获取三维标签旋转动画旋转范围

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型    | 示例          |
|----------------|-------|-------------|
| 旋转范围 | Array | [0,Math.PI] |

调用方式：

```javascript
    /**
 * 获取三维标签旋转动画旋转范围
 * @function getRotationAngle
 * @returns {Array} 旋转范围
 */
let angle = mark.getRotationAngle();
```

### setRotationAngle

设置三维标签旋转动画旋转范围

| 名称  | 说明   | 类型    | 是否必须 | 示例          |
|-----|------|-------|------|-------------|
| angle   | 旋转范围 | Array | 是    | [0,Math.PI] |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签旋转动画旋转范围,值域[0,2π]
 * @function setRotationAngle
 * @param {Array} angle 旋转范围
 * @return {void}
 */
mark.setRotationAngle([
    0,
    Math.PI
]);
```

### getRotationDuration

获取三维标签旋转动画循环一次的时间

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例   |
|----------------|-----------------|------|
| 三维标签旋转动画循环一次的时间 | Number | 1000 |

调用方式：

```javascript
    /**
 * 获取三维标签旋转动画循环一次的时间
 * @function getRotationDuration
 * @returns {Number} 三维标签旋转动画循环一次的时间
 */
let duration = mark.getRotationDuration();
```

### setRotationDuration

设置三维标签旋转动画循环一次的时间

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| duration   | 三维标签旋转动画循环一次的时间 | Number | 是    | 2000 |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签旋转动画循环一次的时间，单位为毫秒
 * @function setRotationDuration
 * @param {Number} duration 三维标签旋转动画循环一次的时间
 * @return {void}
 */
mark.setRotationDuration(2000);
```

### getRotationReciprocate

获取三维标签旋转动画是否往复运动

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例   |
|----------------|-----------------|------|
| 是否往复运动 | Boolean | true |

调用方式：

```javascript
    /**
 * 获取三维标签旋转动画是否往复运动
 * @function getRotationReciprocate
 * @returns {Boolean} 是否往复运动
 */
let reciprocate = mark.getRotationDuration();
```

### setRotationReciprocate

设置三维标签旋转动画是否往复运动

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| reciprocate   | 是否往复运动 | Boolean | 是    | true |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签旋转动画是否往复运动
 * @function setRotationReciprocate
 * @param {Boolean} reciprocate 是否往复运动
 * @return {void}
 */
mark.setRotationReciprocate(false);
```

### getScale

获取三维标签比例

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例  |
|----------------|-----------------|-----|
| 三维标签比例 | Number | 1   |

调用方式：

```javascript
    /**
 * 获取三维标签比例
 * @function getScale
 * @returns {Number} 三维标签比例
 */
let scale = mark.getScale();
```

### setScale

设置三维标签比例

| 名称  | 说明   | 类型   | 是否必须 | 示例  |
|-----|------|------|------|-----|
| scale   | 三维标签比例 | Number | 是    | 2   |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签比例
 * @function setScale
 * @param {Number} scale 三维标签比例
 * @return {void}
 */
mark.setScale(2);
```

### getColor

获取三维标签面颜色（自定义三维标签实体类无效）

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例  |
|----------------|-----------------|-----|
| 三维标签面颜色 | Engine.Color |    |

调用方式：

```javascript
    /**
 * 获取三维标签面颜色
 * @function getColor
 * @returns {Engine.Color} 三维标签面颜色
 */
let color = mark.getColor();
```

### setColor

设置三维标签面颜色（自定义三维标签实体类无效）

| 名称  | 说明   | 类型   | 是否必须 | 示例                |
|-----|------|------|------|-------------------|
| color   | 三维标签面颜色 | Engine.Color | 是    | new Engine.Color() |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签面颜色
 * @function setColor
 * @param {Engine.Color} color 三维标签面颜色
 * @return {void}
 */
mark.setColor(new Engine.Color());
```

### getWireframeColor

获取三维标签线框颜色（自定义三维标签实体类无效）

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明          | 类型              | 示例  |
|----------------|-----------------|-----|
| 三维标签线框颜色 | Engine.Color |    |

调用方式：

```javascript
    /**
 * 获取三维标签线框颜色
 * @function getWireframeColor
 * @returns {Engine.Color} 三维标签线框颜色
 */
let color = mark.getWireframeColor();
```

### setWireframeColor

设置三维标签线框颜色（自定义三维标签实体类无效）

| 名称  | 说明   | 类型   | 是否必须 | 示例                |
|-----|------|------|------|-------------------|
| wireframeColor   | 三维标签线框颜色 | Engine.Color | 是    | new Engine.Color() |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 设置三维标签线框颜色
 * @function setWireframeColor
 * @param {Engine.Color} wireframeColor 三维标签线框颜色
 * @return {void}
 */
mark.setWireframeColor(new Engine.Color());
```

### destroy

销毁三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 销毁三维标签
 * @function destroy
 * @return {void}
 */
mark.destroy();
```

### update

更新容器内的三维标签实体对象

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 更新容器内的三维标签实体对象
 * @function update
 * @return {void}
 */
mark.update();
```

### hide

隐藏三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 隐藏三维标签
 * @function hide
 * @return {void}
 */
mark.hide();
```

### show

显示三维标签

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 显示三维标签
 * @function show
 * @return {void}
 */
mark.show();
```

### play

开始动画效果

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 开始动画效果
 * @function play
 * @return {void}
 */
mark.play();
```

### pause

暂停动画效果

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 暂停动画效果
 * @function pause
 * @return {void}
 */
mark.pause();
```

### stop

停止动画效果

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| 无   | null | null | null | null |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 停止动画效果
 * @function stop
 * @return {void}
 */
mark.stop();
```

### onHover

三维标签对象的悬浮事件,需要GlobalData.Hover开启才能生效

| 名称  | 说明   | 类型   | 是否必须 | 示例   |
|-----|------|------|------|------|
| callback   | 三维标签对象悬浮事件的回调函数 | Function | 是    | function () {console.log("hover")} |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /*
     * 三维标签对象的悬浮事件
     * @function onHover
     * @param {Function} callback 三维标签对象悬浮事件的回调函数
     * @return {void}
     */
mark.onHover(function () {
    console.log("hover")
});
```

### onClick

三维标签对象的点击事件

| 名称  | 说明   | 类型   | 是否必须 | 示例                                 |
|-----|------|------|------|------------------------------------|
| callback   | 三维标签对象点击事件的回调函数 | Function | 是    | function () {console.log("click")} |

| 返回值说明 | 类型   | 示例   |
|-------|------|------|
| 无     | null | null |

调用方式：

```javascript
    /**
 * 三维标签对象的点击事件
 * @function onClick
 * @param {Function} callback 三维标签对象点击事件的回调函数
 * @return {void}
 */
mark.onClick(function () {
    console.log("click")
});
```

# 三维标签实体的配置项

位于：Engine.Plugins.Marker.Marker3DEntityConfig

## 实例化

```javascript
let entityConfig = new Engine.Marker.Marker3DEntityConfig();
```

## 属性

### color

```javascript
        /**
 * 实体面颜色（自定义实体无效）
 * @var {Engine.Color} color
 */
```

### wireframeColor

```javascript
        /**
 * 实体线框颜色，（自定义实体无效）
 * @var {Engine.Color} color
 */
```

### size

```javascript
        /**
 * 三维标签实体尺寸，默认3000，单位和场景单位保持一致
 * @var {Engine.Color} size
 */
```

### object

```javascript
        /**
 * 三维标签实体(仅自定义实体有效)
 * @var {THREE.Object3D} object
 */
```

# ReversePyramidMarker3D 倒金字塔型三维标签实体

位于：Engine.Plugins.Marker.ReversePyramidMarker3D

## 实例化

```javascript
        let entityConfig = new Engine.Marker.Marker3DEntityConfig();
entityConfig = 4000;
var entity = new Engine.Marker.ReversePyramidMarker3D(entityConfig);
```

# RhomboidOctahedronMarker3D 菱形八面体型三维标签实体

位于：Engine.Plugins.Marker.RhomboidOctahedronMarker3D

## 实例化

```javascript
        let entityConfig = new Engine.Marker.Marker3DEntityConfig();
entityConfig = 4000;
var entity = new Engine.Marker.RhomboidOctahedronMarker3D(entityConfig);
```

# CustomMarker3D 自定义型三维标签实体

位于：Engine.Plugins.Marker.CustomMarker3D

## 实例化

```javascript
        let entityConfig = new Engine.Marker.Marker3DEntityConfig();
entityConfig.object = new THREE.Mesh();
var entity = new Engine.Marker.CustomMarker3D(entityConfig);
```
