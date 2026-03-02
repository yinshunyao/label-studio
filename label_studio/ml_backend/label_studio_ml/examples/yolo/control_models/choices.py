import logging
import os
import numpy as np
import time
import torch
from threading import Lock

from control_models.base import ControlModel
from typing import List, Dict, ClassVar


logger = logging.getLogger(__name__)


class ChoicesModel(ControlModel):
    """
    Class representing a Choices (classes) control tag for YOLO model.
    """

    type = "Choices"
    model_path = os.getenv("YOLO_MODEL_CHOICES", "yolov8n-cls.pt")
    _single_indexes = None
    _single_model_names = None
    _single_index_tensor_cache = None
    _single_index_tensor_cache_device = None
    _single_cache_lock: ClassVar[Lock] = Lock()
    _single_cache: ClassVar[dict] = {}

    @classmethod
    def is_control_matched(cls, control) -> bool:
        # check object tag type
        if control.objects[0].tag != "Image":
            return False
        # support both Choices and Taxonomy because of their similarity
        return control.tag in [cls.type, "Taxonomy"]

    def predict_regions(self, path) -> List[Dict]:
        results = self.model.predict(path)
        self.debug_plot(results[0].plot())
        return self.create_choices(results, path)

    def create_choices(self, results, path):
        logger.debug(f"create_choices: {self.from_name}")
        t0 = time.perf_counter()
        mode = self.control.attr.get("choice", "single")
        probs_tensor = results[0].probs.data
        t_cache_init = 0.0
        t_prob_select = 0.0
        t_topk = 0.0
        t_format = 0.0

        # single
        if mode in ["single", "single-radio"]:
            # 全局缓存固定标签映射，避免每个请求重复构建（分类场景标签可能接近 1000 类）
            t_cache_start = time.perf_counter()
            cache_key = (self.model_path, frozenset(self.label_map.keys()))
            single_cache = self._single_cache.get(cache_key)
            if single_cache is None:
                with self._single_cache_lock:
                    single_cache = self._single_cache.get(cache_key)
                    if single_cache is None:
                        single_indexes = [
                            i for i, name in self.model.names.items() if name in self.label_map
                        ]
                        single_model_names = [self.model.names[i] for i in single_indexes]
                        single_cache = (single_indexes, single_model_names)
                        self._single_cache[cache_key] = single_cache
            self._single_indexes, self._single_model_names = single_cache
            t_cache_init = time.perf_counter() - t_cache_start

            if not self._single_indexes:
                logger.debug("No choices found: no label-map intersection for single mode")
                return []

            # 仅在设备上选择候选类别 + top1/top5，避免全量 cpu().numpy() 拷贝
            t_prob_start = time.perf_counter()
            current_device = str(probs_tensor.device)
            if (
                self._single_index_tensor_cache is None
                or self._single_index_tensor_cache_device != current_device
                or self._single_index_tensor_cache.numel() != len(self._single_indexes)
            ):
                self._single_index_tensor_cache = probs_tensor.new_tensor(
                    self._single_indexes, dtype=torch.long
                )
                self._single_index_tensor_cache_device = current_device

            candidate_probs = probs_tensor.index_select(0, self._single_index_tensor_cache)
            t_prob_select = time.perf_counter() - t_prob_start

            t_topk_start = time.perf_counter()
            best_index = int(candidate_probs.argmax().item())
            best_prob = float(candidate_probs[best_index].item())
            probs = [best_prob]
            names = [self._single_model_names[best_index]]

            topk_count = min(5, int(candidate_probs.shape[0]))
            if topk_count > 0:
                topk_values, topk_indexes = candidate_probs.topk(topk_count)
                names_sample = [
                    self._single_model_names[int(i)]
                    for i in topk_indexes.detach().cpu().tolist()
                ]
                topk_scores_sample = [float(v) for v in topk_values.detach().cpu().tolist()]
            else:
                names_sample = []
                topk_scores_sample = []
            t_topk = time.perf_counter() - t_topk_start
        # multi
        else:
            data = probs_tensor.detach().cpu().numpy()
            # get indexes of data where data >= self.model_score_threshold
            indexes = np.where(data >= self.model_score_threshold)
            probs = data[indexes].tolist()
            names = [self.model.names[int(i)] for i in indexes[0]]
            names_sample = names[:5]
            topk_scores_sample = probs[:5]

        if not probs:
            logger.debug("No choices found")
            return []

        t_format_start = time.perf_counter()
        score = np.mean(probs)
        if mode not in ["single", "single-radio"]:
            names_sample = names[:5]
            topk_scores_sample = probs[:5]
        t_format = time.perf_counter() - t_format_start
        elapsed = time.perf_counter() - t0
        logger.debug(
            "choices summary: task=%s, from=%s, to=%s, mode=%s, threshold=%s, score=%.6f, "
            "probs_count=%d, names_count=%d, names_sample=%s, topk_scores_sample=%s, "
            "timing(cache=%.4fs, select=%.4fs, topk=%.4fs, format=%.4fs), elapsed=%.4fs",
            path,
            self.from_name,
            self.to_name,
            mode,
            self.model_score_threshold,
            score,
            len(probs),
            len(names),
            names_sample,
            topk_scores_sample,
            t_cache_init,
            t_prob_select,
            t_topk,
            t_format,
            elapsed,
        )

        if score < self.model_score_threshold:
            logger.debug(f"Score is too low for single choice: {names[0]} = {probs[0]}")
            return []

        # map to Label Studio labels
        output_labels = [
            self.label_map[name] for name in names if name in self.label_map
        ]

        # add new region with rectangle
        return [
            {
                "from_name": self.from_name,
                "to_name": self.to_name,
                "type": "choices",
                "value": {"choices": output_labels},
                "score": float(score),
            }
        ]
