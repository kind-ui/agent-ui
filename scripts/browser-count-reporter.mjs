export default class BrowserCountReporter {
  printsToStdio() {
    return true;
  }

  onBegin(_config, suite) {
    console.log(`KIND_BROWSER_TEST_COUNT=${suite.allTests().length}`);
  }

  onError(error) {
    console.error(error.stack ?? error.message);
  }
}
