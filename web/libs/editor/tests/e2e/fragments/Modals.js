const { I } = inject();

module.exports = {
  seeWarning(text) {
    I.seeElement(".ant-modal");
    I.see("警告");
    I.see(text);
    I.waitTicks(3);
    I.see("确定");
  },
  dontSeeWarning(text) {
    I.dontSeeElement(".ant-modal");
    I.dontSee("Warning");
    I.dontSee(text);
  },
  closeWarning() {
    I.click("OK");
    I.waitToHide(".ant-modal");
  },
};
