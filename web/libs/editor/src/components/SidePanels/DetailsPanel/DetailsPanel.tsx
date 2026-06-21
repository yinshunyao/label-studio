import { inject, observer } from "mobx-react";
import type { FC, ReactNode } from "react";
import { cn } from "../../../utils/bem";
import { Comments as CommentsComponent } from "../../Comments/Comments";
import { AnnotationHistory } from "../../CurrentEntity/AnnotationHistory";
import { OperationLogs } from "../../OperationLogs/OperationLogs";
import { PanelBase, type PanelProps } from "../PanelBase";
import "./DetailsPanel.scss";
import { RegionDetailsMain, RegionDetailsMeta } from "./RegionDetails";
import { RegionItem } from "./RegionItem";
import { Relations as RelationsComponent } from "./Relations";
// eslint-disable-next-line
// @ts-ignore
import { RelationsControls } from "./RelationsControls";
import { EmptyState } from "../Components/EmptyState";

const InspectorGlyph = ({ children }: { children: ReactNode }) => (
  <svg className="empty-state-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

const SelectionGlyph = () => (
  <InspectorGlyph>
    <path d="M6 5.5 17.5 11 12.8 13.1 10.8 18.3 6 5.5Z" />
    <path d="M13.2 13.2 17.5 17.5" />
  </InspectorGlyph>
);

const RelationGlyph = () => (
  <InspectorGlyph>
    <rect x="4" y="5" width="5.5" height="5.5" rx="1.4" />
    <rect x="14.5" y="5" width="5.5" height="5.5" rx="1.4" />
    <rect x="9.2" y="15" width="5.5" height="5.5" rx="1.4" />
    <path d="M9.5 8h5M8.3 10.4l2.5 4.8M15.7 10.4l-2.5 4.8" />
  </InspectorGlyph>
);

interface DetailsPanelProps extends PanelProps {
  regions: any;
  selection: any;
}

const normalizeTagName = (name?: string) => (name ? String(name).replace(/@.*$/, "") : "");

const formatClassificationDisplay = (value: string, score: unknown) => {
  if (typeof score !== "number" || Number.isNaN(score)) return value;
  return `${value} ${score.toFixed(2)}`;
};

const getClassificationInfo = (store: any) => {
  const selected = store?.annotationStore?.selectedHistory ?? store?.annotationStore?.selected;
  const rawResults = selected?._initialAnnotationObj;

  const controls = Array.from(store?.annotationStore?.names?.values?.() ?? []).filter(
    (tag: any) => tag?.isControlTag && (tag?.type === "choices" || tag?.type === "taxonomy"),
  );
  if (!controls.length) return [];

  const safeResults = Array.isArray(rawResults) ? rawResults : [];
  const controlsByName = new Map(controls.map((tag: any) => [normalizeTagName(tag?.name), tag]));
  const grouped = new Map<
    string,
    {
      controlName: string;
      values: Set<string>;
    }
  >();

  controls.forEach((control: any) => {
    const normalizedName = normalizeTagName(control?.name);

    if (!normalizedName) return;

    grouped.set(normalizedName, {
      controlName: control?.name ?? normalizedName,
      values: new Set<string>(),
    });
  });

  safeResults.forEach((result: any) => {
    if (!result || typeof result !== "object") return;
    if (result.type !== "choices" && result.type !== "taxonomy") return;

    const normalizedFromName = normalizeTagName(result.from_name);
    const control = controlsByName.get(normalizedFromName);

    if (!control) return;

    const values =
      result.type === "choices"
        ? (result.value?.choices ?? []).filter((item: unknown) => typeof item === "string")
        : (result.value?.taxonomy ?? [])
            .map((path: unknown) => (Array.isArray(path) ? path.join(" / ") : ""))
            .filter(Boolean);

    if (!values.length) return;

    if (!grouped.has(normalizedFromName)) return;

    const target = grouped.get(normalizedFromName)!;

    const score = result.score;
    values.forEach((value: string) => target.values.add(formatClassificationDisplay(value, score)));
  });

  return Array.from(grouped.values()).map((item) => ({
    controlName: item.controlName,
    values: item.values.size ? Array.from(item.values) : ["-"],
  }));
};

const DetailsPanelComponent: FC<DetailsPanelProps> = ({ currentEntity, regions, ...props }) => {
  const selectedRegions = regions.selection;

  return (
    <PanelBase {...props} currentEntity={currentEntity} name="details" title="详情">
      <Content selection={selectedRegions} currentEntity={currentEntity} />
    </PanelBase>
  );
};

const DetailsComponent: FC<DetailsPanelProps> = ({ currentEntity, regions }) => {
  const selectedRegions = regions.selection;

  return (
    <div className={cn("details-tab").toClassName()}>
      <Content selection={selectedRegions} currentEntity={currentEntity} />
    </div>
  );
};

const Content: FC<any> = observer(function Content({ selection, currentEntity }: any): JSX.Element {
  return <>{selection.size ? <RegionsPanel regions={selection} /> : <GeneralPanel currentEntity={currentEntity} />}</>;
});

const CommentsTab: FC<any> = inject("store")(
  observer(function CommentsTab({ store }: any): JSX.Element {
    return (
      <>
        {store.hasInterface("annotations:comments") && store.commentStore.isCommentable && (
          <div className={cn("comments-panel").toClassName()}>
            <div className={cn("comments-panel").elem("section-tab").toClassName()}>
              <div className={cn("comments-panel").elem("section-content").toClassName()}>
                <CommentsComponent
                  annotationStore={store.annotationStore}
                  commentStore={store.commentStore}
                  cacheKey={`task.${store.task.id}`}
                />
              </div>
            </div>
          </div>
        )}
      </>
    );
  }),
);

const RelationsTab: FC<any> = inject("store")(
  observer(function RelationsTab({ currentEntity }: any): JSX.Element {
    const { relationStore } = currentEntity;
    const hasRelations = relationStore.size > 0;

    return (
      <>
        <div className={cn("relations").toClassName()}>
          <div className={cn("relations").elem("section-tab").toClassName()}>
            {hasRelations ? (
              <>
                <div className={cn("relations").elem("view-control").toClassName()}>
                  <div className={cn("relations").elem("section-head").toClassName()}>关系 ({relationStore.size})</div>
                  <RelationsControls relationStore={relationStore} />
                </div>
                <div className={cn("relations").elem("section-content").toClassName()}>
                  <RelationsComponent relationStore={relationStore} />
                </div>
              </>
            ) : (
              <EmptyState
                icon={<RelationGlyph />}
                header="在区域之间创建关系"
                description={<>链接区域以定义它们之间的关系</>}
                // learnMore={{
                //   href: getDocsUrl("guide/labeling#Add-relations-between-annotations"),
                //   text: "Learn more",
                //   testId: "relations-panel-learn-more",
                // }}
              />
            )}
          </div>
        </div>
      </>
    );
  }),
);

const HistoryTab: FC<any> = inject("store")(
  observer(function HistoryTab({ store, currentEntity }: any): JSX.Element {
    const showAnnotationHistory = store.hasInterface("annotations:history");

    return (
      <>
        <div className={cn("history").toClassName()}>
          <div className={cn("history").elem("section-tab").toClassName()}>
            <AnnotationHistory
              inline
              enabled={showAnnotationHistory}
              sectionHeader={
                <>
                  标注历史
                  <span>#{currentEntity.pk ?? currentEntity.id}</span>
                </>
              }
            />
          </div>
        </div>
      </>
    );
  }),
);

const InfoTab: FC<any> = inject("store")(
  observer(function InfoTab({ selection, store }: any): JSX.Element {
    const nothingSelected = !selection || selection.size === 0;
    const classificationInfo = getClassificationInfo(store);

    return (
      <>
        <div className={cn("info").toClassName()}>
          <div className={cn("info").elem("section-tab").toClassName()}>
            {nothingSelected && classificationInfo.length > 0 ? (
              <div className={cn("info").elem("classification").toClassName()}>
                {classificationInfo.map((item) => (
                  <div key={item.controlName} className={cn("info").elem("classification-item").toClassName()}>
                    <div className={cn("info").elem("classification-values").toClassName()}>
                      {item.values.map((value) => (
                        <mark key={`${item.controlName}-${value}`} className={cn("info").elem("classification-chip").toClassName()}>
                          {value}
                        </mark>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : nothingSelected ? (
              <EmptyState
                icon={<SelectionGlyph />}
                header="未选择区域"
                description={<>请选择一个区域以查看详情。</>}
              />
            ) : (
              <>
                <RegionsPanel regions={selection} />
              </>
            )}
          </div>
        </div>
      </>
    );
  }),
);

const GeneralPanel: FC<any> = inject("store")(
  observer(function GeneralPanel({ store, currentEntity }: any): JSX.Element {
    const { relationStore } = currentEntity;
    return (
      <>
        <div className={cn("details").elem("section").toClassName()}>
          <div className={cn("details").elem("view-control").toClassName()}>
            <div className={cn("details").elem("section-head").toClassName()}>关系 ({relationStore.size})</div>
            <RelationsControls relationStore={relationStore} />
          </div>
          <div className={cn("details").elem("section-content").toClassName()}>
            <RelationsComponent relationStore={relationStore} />
          </div>
        </div>
        {store.hasInterface("annotations:comments") && store.commentStore.isCommentable && (
          <div className={cn("details").elem("section").toClassName()}>
            <div className={cn("details").elem("section-head").toClassName()}>评论</div>
            <div className={cn("details").elem("section-content").toClassName()}>
              <CommentsComponent
                annotationStore={store.annotationStore}
                commentStore={store.commentStore}
                cacheKey={`task.${store.task.id}`}
              />
            </div>
          </div>
        )}
      </>
    );
  }),
);

GeneralPanel.displayName = "GeneralPanel";

const RegionsPanel: FC<{ regions: any }> = observer(function RegionsPanel({ regions }: { regions: any }): JSX.Element {
  return (
    <div>
      {regions.list.map((reg: any) => {
        return <SelectedRegion key={reg.id} region={reg} />;
      })}
    </div>
  );
});

const SelectedRegion: FC<{ region: any }> = observer(function SelectedRegion({ region }: { region: any }): JSX.Element {
  return <RegionItem region={region} mainDetails={RegionDetailsMain} metaDetails={RegionDetailsMeta} />;
});

const OperationLogTab: FC<any> = inject("store")(
  observer(function OperationLogTab({ store }: any): JSX.Element {
    return (
      <>
        <div className={cn("operation-log").toClassName()}>
          <div className={cn("operation-log").elem("section-tab").toClassName()}>
            <OperationLogs inline />
          </div>
        </div>
      </>
    );
  }),
);

export const Comments = CommentsTab;
export const History = HistoryTab;
export const Relations = RelationsTab;
export const Info = InfoTab;
export const OperationLog = OperationLogTab;
export const Details = observer(DetailsComponent);
export const DetailsPanel = observer(DetailsPanelComponent);
