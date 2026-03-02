import { useEffect } from "react";
import { useHistory } from "react-router";

export const DatasetsCompatPage = () => {
  const history = useHistory();

  useEffect(() => {
    history.replace("/hq-dataset");
  }, [history]);

  return null;
};

DatasetsCompatPage.title = "数据集库";
DatasetsCompatPage.path = "/datasets";
DatasetsCompatPage.exact = true;
