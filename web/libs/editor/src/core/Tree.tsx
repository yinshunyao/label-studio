import { getParentOfType, getType } from "mobx-state-tree";
import type { IAnyComplexType, IAnyStateTreeNode } from "mobx-state-tree/dist/internal";

import Registry from "./Registry";
import { parseValue } from "../utils/data";
import { isSelfServe } from "../utils/billing";
import { FF_BULK_ANNOTATION, FF_DEV_3391, isFF } from "../utils/feature-flags";
import { guidGenerator } from "../utils/unique";

interface ConfigNodeBaseProps {
  id: string;
  type: string;
  tagName: string;
}

interface ConfigNode extends ConfigNodeBaseProps {
  // [key: string]: string,
  children?: ConfigNode[];
  value?: string;
}

interface IAnnotation {
  id: string;
  ids: Map<string, IAnyStateTreeNode>;
}

export const TRAVERSE_SKIP = "skip";
export const TRAVERSE_STOP = "stop";

function translateXmlParseError(message?: string | null) {
  if (!message) return "配置 XML 解析错误";

  return message
    .replace(/^This page contains the following errors:\s*/i, "配置解析错误：")
    .replace(/Below is a rendering of the page up to the first error\.?/gi, "")
    .replace(/error on line (\d+) at column (\d+):/gi, "第 $1 行第 $2 列：")
    .replace(/Extra content at the end of the document/gi, "文档末尾存在多余内容")
    .replace(/Opening and ending tag mismatch/gi, "开始标签与结束标签不匹配")
    .replace(/Start tag expected/gi, "缺少开始标签")
    .replace(/Premature end of data in tag/gi, "标签数据提前结束")
    .replace(/Couldn't find end of Start Tag/gi, "找不到开始标签的结束符")
    .replace(/Expected '>?'/gi, "缺少 '>'")
    .replace(/Entity '[^']+' not defined/gi, "未定义的实体引用")
    .replace(/Attribute without value/gi, "属性缺少值")
    .replace(/Unescaped '<' not allowed in attributes values/gi, "属性值中不允许未转义的 '<'")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function detectParseError(doc?: Document) {
  let node = doc?.children?.[0];

  for (let i = 0; i < 3; i++) {
    if (node?.tagName === "parsererror") return translateXmlParseError(node.textContent);
    node = node?.children?.[0];
  }
}

const deepReplaceAttributes = (root: Element, idx: number, indexFlag: string) => {
  function recursiveClone(node: Element) {
    if (node.attributes === undefined) return;

    const attrNames = Array.from(node.attributes).map((att) => att.name);

    for (const name of attrNames) {
      const value = node.getAttribute(name);

      node.setAttribute(name, value?.replace?.(indexFlag, `${idx}`) ?? "");
    }

    node.childNodes.forEach((node) => recursiveClone(node as Element));
  }

  recursiveClone(root);
};

function tagIntoObject(node: Element, taskData: Record<string, any>, replaces?: Record<string, string>): ConfigNode {
  const props = attrsToProps(node, replaces);
  // Keep `<Chat />` authoring syntax, but normalize to internal paragraphs engine.
  // This avoids runtime parse failures when chat alias registration order is delayed.
  const rawType = node.tagName.toLowerCase();
  const type = rawType === "chat" ? "paragraphs" : rawType;
  if (rawType === "chat") {
    props.layout = props.layout ?? "dialogue";
    props.namekey = props.namekey ?? "role";
    props.textkey = props.textkey ?? "content";
  }
  const indexFlag = props.indexflag ?? "{{idx}}";
  const id = isFF(FF_DEV_3391) ? (node.getAttribute("name") ?? guidGenerator()) : guidGenerator();
  const data: ConfigNode = {
    ...props,
    id,
    tagName: node.tagName,
    type,
  };

  if (type === "repeater") {
    const repeaterArray = parseValue(props.on, taskData) || [];
    const views = [];

    for (let i = 0; i < repeaterArray.length; i++) {
      const newReplaces: Record<string, string> = { ...replaces, [indexFlag]: i };
      const view = {
        id: guidGenerator(),
        tagName: "View",
        type: "view",
        children: [...node.children].map((child) => {
          const clonedNode = child.cloneNode(true) as Element;

          deepReplaceAttributes(clonedNode, i, indexFlag);

          return tagIntoObject(clonedNode, taskData, newReplaces);
        }),
      };

      views.push(view);
    }

    data.tagName = "View";

    if (props.mode === "pagination") {
      data.type = "pagedview";
    } else {
      data.type = "view";
    }

    data.children = views;
  }
  // contains only text nodes; HyperText can contain any structure
  else if (node.childNodes.length && (!node.children.length || type === "hypertext")) {
    data.value = node.innerHTML?.trim() || data.value || "";
  } else if (node.children.length) {
    data.children = [...node.children].map((child) => tagIntoObject(child, taskData));
  }

  return data;
}

/**
 * Function to convert CSS string to object
 * @param {string} style
 * @returns {object}
 */
function cssConverter(style: string) {
  if (!style) return null;

  const result: Record<string, string> = {};
  const attributes = style.split(";");

  let firstIndexOfColon;
  let i;
  let key;
  let value;

  for (i = 0; i < attributes.length; i++) {
    firstIndexOfColon = attributes[i].indexOf(":");
    key = attributes[i].substring(0, firstIndexOfColon);
    value = attributes[i].substring(firstIndexOfColon + 1);

    key = key.replace(/ /g, "");
    if (key.length < 1) {
      continue;
    }

    if (value[0] === " ") {
      value = value.substring(1);
    }

    if (value[value.length - 1] === " ") {
      value = value.substring(0, value.length - 1);
    }

    const ukey = key.replace(/(-.)/g, (x) => x[1].toUpperCase());

    result[ukey] = value;
  }

  return result;
}

/**
 *
 * @param {*} attrs
 */
function attrsToProps(node: Element, replaces?: Record<string, string>): Record<string, any> {
  const props: Record<string, any> = {};

  if (!node) return props;

  for (const attr of node.attributes) {
    const { name, value } = attr;

    if (name !== "value" && ["true", "false"].includes(value)) {
      // Convert node of Tree to boolean value
      props[name.toLowerCase()] = value === "true";
    } else {
      if (replaces) {
        let finalValue = value;

        for (const [key, index] of Object.entries(replaces)) {
          finalValue = finalValue.replace(key, index);
        }
        props[name.toLowerCase()] = finalValue;
      } else {
        props[name.toLowerCase()] = value;
      }
    }
  }

  return props;
}

/**
 *
 * @param {string} html
 */
function treeToModel(html: string, store: { task: { dataObj: Record<string, any> } }): ConfigNode {
  const parser = new DOMParser();

  const doc = parser.parseFromString(html, "application/xml");

  const root = doc?.children?.[0];
  const parserError = detectParseError(doc);

  if (parserError) {
    throw new Error(parserError);
  }

  return tagIntoObject(root, store.task?.dataObj ?? {});

  // this.serializer = new XMLSerializer();

  // this.initRoot();

  // const root = buildData(Object.values(document)[0]);

  // root.children = addNode(Object.values(document)[0]);

  // return root;
}

/**
 * Render items of tree
 * @param {*} el
 */
function renderItem(ref: IAnyStateTreeNode, annotation: IAnnotation, includeKey = true) {
  let el = ref;

  if (el == null) return null;

  if (isFF(FF_DEV_3391)) {
    const rawId = el.id ?? el.name;

    // Missing annotation must not drop the node: store.root is not parented under Annotation,
    // so item.annotation is null. Still render the live tag (BIM iframe, etc.).
    if (annotation && rawId) {
      el = annotation.ids.get(cleanUpId(rawId)) || el;
    }
  }

  if (!el) {
    console.error(`Can't find element ${ref.id ?? ref.name} in annotation ${annotation?.id}`);
    return null;
  }

  const type = getType(el);
  const identifierAttribute = type.identifierAttribute;
  const typeName = type.name;
  const View = Registry.getViewByModel(typeName);

  const isBulkMode = isFF(FF_BULK_ANNOTATION) && !isSelfServe() && annotation?.store?.hasInterface("annotation:bulk");
  const isNotIndependentTag = el.isIndependent !== true;
  if (isBulkMode && isNotIndependentTag) {
    return null;
  }

  if (!View) {
    throw new Error(`No view for model: ${typeName}`);
  }
  const key = (identifierAttribute && el[identifierAttribute]) || guidGenerator();

  return <View key={includeKey ? key : undefined} item={el} />;
}

/**
 *
 * @param {*} item
 */
function renderChildren(item: IAnyStateTreeNode, annotation: IAnnotation) {
  if (item && item.children && item.children.length) {
    const ann = annotation ?? item.annotation ?? item.annotationStore?.selected;

    return item.children.map((el: IAnyStateTreeNode) => {
      if (el == null) return null;
      return renderItem(el, ann);
    });
  }
  return null;
}

/**
 *
 * @param {*} obj
 * @param {*} classes
 */
export function findParentOfType(obj: IAnyStateTreeNode, classes: IAnyComplexType[]) {
  for (const c of classes) {
    try {
      const p = getParentOfType(obj, c);

      if (p) return p;
    } catch (err) {
      console.error(err);
    }
  }

  return null;
}

/**
 *
 * @param {*} obj
 * @param {*} classes
 */
function filterChildrenOfType(obj: IAnyStateTreeNode, classes: string | string[]) {
  const res: IAnyStateTreeNode[] = [];
  const cls = Array.isArray(classes) ? classes : [classes];

  traverseTree(obj, (node) => {
    for (const c of cls) {
      if (getType(node).name === c) res.push(node);
    }
  });

  return res;
}

type TraverseResult = void | typeof TRAVERSE_SKIP | typeof TRAVERSE_STOP;

function traverseTree(root: IAnyStateTreeNode, cb: (node: IAnyStateTreeNode) => TraverseResult) {
  const visitNode = (node: IAnyStateTreeNode): TraverseResult => {
    if (node == null) return;

    const res = cb(node);

    if (res === TRAVERSE_SKIP) return;
    if (res === TRAVERSE_STOP) return TRAVERSE_STOP;

    const children = node.children;

    if (!children) return;

    // Snapshot before walking: updateValue may push children during the same visit.
    const list = typeof children[Symbol.iterator] === "function" ? Array.from(children) : [];

    for (const chld of list) {
      if (chld == null) continue;

      const visit = visitNode(chld);

      if (visit === TRAVERSE_STOP) return TRAVERSE_STOP;
    }
  };

  if (root == null) return;
  visitNode(root);
}

const cleanUpId = (id: string) => id.replace(/@.*/, "");

function extractNames(root: IAnyStateTreeNode) {
  const objects: IAnyStateTreeNode[] = [];
  const names = new Map<string, IAnyStateTreeNode>();
  const toNames = new Map<string, IAnyStateTreeNode[]>();

  if (root == null) return { names, toNames };

  // hacky way to get all the available object tag names
  const objectTypes = Registry.objectTypes()
    .filter(Boolean)
    .map((type) => type.name.replace("Model", "").toLowerCase());

  traverseTree(root, (node) => {
    if (node?.name) {
      names.set(cleanUpId(node.name), node);
      if (objectTypes.includes(node.type)) objects.push(cleanUpId(node.name));
    }
  });

  // initialize toName bindings [DOCS] name & toName are used to
  // connect different components to each other
  traverseTree(root, (node) => {
    if (!node) return;

    const isControlTag = node.name && !objectTypes.includes(node.type);
    // auto-infer missed toName if there is only one object tag in the config
    if (isControlTag && !node.toname && objects.length === 1) {
      node.toname = objects[0];
    }

    if (node.toname && node.name) {
      const mapped = names.get(cleanUpId(node.name));
      const val = toNames.get(node.toname);

      if (val) {
        if (mapped) val.push(mapped);
      } else {
        toNames.set(node.toname, mapped ? [mapped] : []);
      }
    }
  });

  return { names, toNames };
}

export default {
  renderItem,
  renderChildren,
  treeToModel,
  findParentOfType,
  filterChildrenOfType,
  cssConverter,
  traverseTree,
  extractNames,
  cleanUpId,
};
