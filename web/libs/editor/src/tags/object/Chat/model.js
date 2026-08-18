import { isAlive, types } from "mobx-state-tree";
import Registry from "../../../core/Registry";
import { AreaMixin } from "../../../mixins/AreaMixin";
import NormalizationMixin from "../../../mixins/Normalization";
import RegionsMixin from "../../../mixins/Regions";
import SpanTextMixin from "../../../mixins/SpanText";
import { ChoicesModel } from "../../control/Choices";
import { ParagraphLabelsModel } from "../../control/ParagraphLabels";
import { RatingModel } from "../../control/Rating";
import { TextAreaModel } from "../../control/TextArea/TextArea";
import { ParagraphsModel } from "../Paragraphs/model";
import Utils from "../../../utils";
import { HtxChat } from "./HtxChat";

const withDefaultChatProps = (snapshot = {}) => ({
  ...snapshot,
  // ParagraphsModel expects `type="paragraphs"` internally.
  type: "paragraphs",
  layout: snapshot.layout ?? "dialogue",
  namekey: snapshot.namekey ?? "role",
  textkey: snapshot.textkey ?? "content",
});

// Keep Chat object runtime-compatible with Paragraphs regions (`textrange`) to avoid
// MST reference conversion errors when perRegion controls create/select message areas.
export const ChatModel = ParagraphsModel.preProcessSnapshot(withDefaultChatProps);

const ChatRegionBase = types
  .model("ChatRegionModel", {
    type: "textrange",
    object: types.late(() => types.reference(ChatModel)),

    startOffset: types.integer,
    start: types.string,
    endOffset: types.integer,
    end: types.string,

    states: types.maybeNull(types.array(types.union(ParagraphLabelsModel, TextAreaModel, ChoicesModel, RatingModel))),
  })
  .volatile(() => ({
    text: "",
    hideable: true,
  }))
  .views((self) => ({
    get parent() {
      return isAlive(self) ? self.object : null;
    },
    getRegionElement() {
      return self._spans?.[0];
    },
  }))
  .actions((self) => ({
    beforeDestroy() {
      Utils.HTML.removeSpans(self._spans);
    },

    setText(text) {
      self.text = text;
    },

    fixOffsets(startOffset, endOffset) {
      self.startOffset = startOffset;
      self.endOffset = endOffset;
    },

    serialize() {
      const { start, end } = self;
      const res = {
        value: {
          start,
          end,
          startOffset: self.startOffset,
          endOffset: self.endOffset,
        },
      };

      if (self.object.savetextresult === "yes") {
        res.value.text = self.text;
      }

      return res;
    },
  }));

export const ChatRegionModel = types.compose(
  "ChatRegionModel",
  RegionsMixin,
  AreaMixin,
  NormalizationMixin,
  ChatRegionBase,
  SpanTextMixin,
);

Registry.addTag("chat", ChatModel, HtxChat);
Registry.addObjectType(ChatModel);
Registry.addRegionType(ChatRegionModel, "chat");
