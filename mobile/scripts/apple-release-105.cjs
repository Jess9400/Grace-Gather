// Run with the EAS job's own authentication. No app credentials belong in Git.
const { createRequire } = require("node:module");
const load = createRequire(require.resolve("eas-cli/package.json"));
const root = require("node:path").dirname(
  require.resolve("eas-cli/package.json"),
);
const Status = require(root + "/build/commands/submit/status").default;
const { resolveTestFlightAppAsync } = require(root + "/build/testflight/app");
const { Platform, AppStoreVersion, Build } = load("@expo/apple-utils");
const ios = Platform.IOS;
const version = "1.0.5";
const liveStates = ["READY_FOR_SALE", "READY_FOR_DISTRIBUTION"];
const terminal = [
  ...liveStates,
  "WAITING_FOR_REVIEW",
  "IN_REVIEW",
  "PENDING_DEVELOPER_RELEASE",
  "PENDING_APPLE_RELEASE",
  "PROCESSING_FOR_APP_STORE",
];
const notes = {
  "en-US":
    "Tap a discussion title or preview to read the full conversation. Shared links now include the title and opening lines in your language. You can now choose whether to allow tracking to help us measure our ads. All features remain available if you decline.",
  "pt-BR":
    "Toque no título ou na prévia de uma discussão para ler a conversa completa. Os links compartilhados agora mostram o título e o início do texto no seu idioma. Agora você pode escolher se permite o rastreamento para nos ajudar a avaliar nossos anúncios. Se recusar, poderá continuar usando todos os recursos.",
  ru: "Нажмите на заголовок или начало обсуждения, чтобы открыть его целиком. В ссылках для отправки теперь видны заголовок и начало текста на вашем языке. Теперь вы можете разрешить отслеживание, чтобы помочь нам оценить эффективность рекламы. Если вы откажетесь, все функции останутся доступны.",
  "es-MX":
    "Toca el título o la vista previa de una conversación para leerla completa. Los enlaces compartidos ahora muestran el título y las primeras líneas en tu idioma. Ahora puedes decidir si permites el rastreo para ayudarnos a medir la eficacia de nuestros anuncios. Si lo rechazas, seguirás teniendo acceso a todas las funciones.",
};
notes["es-ES"] = notes["es-MX"];
function check(ok, message) {
  if (!ok) throw new Error(message);
}
class Release extends Status {
  async runAsync() {
    const {
      loggedIn: { actor, graphqlClient },
      privateProjectConfig: { exp, projectId, projectDir },
      analytics,
      vcsClient,
    } = await this.getContextAsync(Status, {
      nonInteractive: true,
      withServerSideEnvironment: null,
    });
    if (projectId !== "84bb1fb4-945a-4071-b317-83f2bdd56382")
      throw Error("Wrong project");
    const app = await resolveTestFlightAppAsync({
      actor,
      graphqlClient,
      exp,
      projectId,
      projectDir,
      analytics,
      vcsClient,
      nonInteractive: true,
      profileName: "testflight-payments",
    });
    if (
      app.id !== "6833897169" ||
      app.attributes.bundleId !== "com.graceandgather.ios"
    )
      throw Error("Wrong app");
    const versions = (await app.getAppStoreVersionsAsync()).filter(
      (v) => v.attributes.platform === ios,
    );
    console.log(
      "Versions",
      versions
        .slice(0, 5)
        .map((v) => [
          v.attributes.versionString,
          v.attributes.appStoreState,
          v.attributes.releaseType,
        ]),
    );
    const prior = versions.find((v) => v.attributes.versionString === "1.0.4");
    let draft = versions.find((v) => v.attributes.versionString === version);
    check(prior, "Missing 1.0.4");
    const builds = await Build.getAsync(app.context, {
      query: {
        filter: { app: app.id, version: "33" },
        limit: 3,
        includes: ["preReleaseVersion"],
      },
      autoPaginate: false,
    });
    const matches = builds.filter(
      (b) => b.attributes.version === "33" &&
        b.getAppVersion() === version &&
        b.getPlatform() === ios,
    );
    check(matches.length === 1 && matches[0].id, "Expected exactly one iOS 1.0.5 build 33");
    const [build] = matches;
    const target = build.id;
    if (draft && terminal.includes(draft.attributes.appStoreState)) {
      check(
        (await draft.getBuildAsync())?.id === target,
        "Different build submitted",
      );
      console.log("Already submitted 1.0.5 (33)");
      return;
    }
    check(
      build &&
        build.attributes.processingState === "VALID" &&
        !build.attributes.expired &&
        build.attributes.usesNonExemptEncryption === false,
      "Build 33 unavailable",
    );
    console.log("Verified Apple access and 1.0.5 build 33");
    if (!liveStates.includes(prior.attributes.appStoreState)) {
      check(
        [
          "WAITING_FOR_REVIEW",
          "IN_REVIEW",
          "PENDING_APPLE_RELEASE",
          "PROCESSING_FOR_APP_STORE",
          "PROCESSING_FOR_DISTRIBUTION",
        ].includes(prior.attributes.appStoreState),
        "1.0.4 requires attention",
      );
      console.log("Waiting for 1.0.4 to go live");
      return;
    }
    if (process.argv[2] !== "--submit-33") return;
    check(versions[0].id === (draft || prior).id, "Newer version exists");
    const open = async () =>
      (await app.getReviewSubmissionsAsync()).filter(
        (s) =>
          s.attributes.platform === ios && s.attributes.state !== "COMPLETE",
      );
    const current = await open();
    const items = (s) =>
      s.getReviewSubmissionItemsAsync({
        query: { includes: ["appStoreVersion"] },
      });
    const matching = (rows) =>
      rows.length === 1 && rows[0].attributes.appStoreVersion?.id === draft?.id;
    if (current.length)
      check(
        current.length === 1 && draft && matching(await items(current[0])),
        "Another submission exists",
      );
    const listings = await prior.getLocalizationsAsync();
    check(
      listings.length === 5 &&
        listings.every((l) => notes[l.attributes.locale]),
      "Check locales",
    );
    if (!draft)
      draft = await AppStoreVersion.createAsync(app.context, {
        id: app.id,
        platform: ios,
        versionString: version,
        copyright: prior.attributes.copyright,
        releaseType: prior.attributes.releaseType,
      });
    check(
      ["PREPARE_FOR_SUBMISSION", "READY_FOR_REVIEW"].includes(
        draft.attributes.appStoreState,
      ),
      "Not editable",
    );
    const existing = await draft.getBuildAsync();
    check(!existing || existing.id === target, "Different build attached");
    const localized = await draft.getLocalizationsAsync();
    check(localized.length === listings.length, "Incomplete localization");
    for (const l of localized) {
      const { locale, whatsNew } = l.attributes;
      const old = listings.find(
        (v) => v.attributes.locale === locale,
      )?.attributes;
      check(
        old &&
          (!whatsNew ||
            whatsNew === notes[locale] ||
            whatsNew === old.whatsNew),
        "Review custom release notes",
      );
      const attrs = { whatsNew: notes[locale] };
      for (const key of [
        "description",
        "keywords",
        "supportUrl",
        "marketingUrl",
        "promotionalText",
      ])
        attrs[key] = l.attributes[key] || old[key];
      check(
        attrs.description && attrs.keywords && attrs.supportUrl,
        "Missing metadata",
      );
      if (Object.keys(attrs).some((k) => l.attributes[k] !== attrs[k]))
        await l.updateAsync(attrs);
    }
    const review = await draft.getAppStoreReviewDetailAsync();
    const old = (await prior.getAppStoreReviewDetailAsync()).attributes;
    const fields = [
      "contactFirstName",
      "contactLastName",
      "contactPhone",
      "contactEmail",
      "demoAccountName",
      "demoAccountPassword",
      "demoAccountRequired",
    ];
    const info = Object.fromEntries(
      fields.map((k) => [k, review.attributes[k] ?? old[k]]),
    );
    const prefix =
      "Grace & Gather 1.0.5 adds optional ad measurement through Meta. Declining tracking does not limit app functionality. Sandbox transactions are excluded.";
    const priorNotes = review.attributes.notes || old.notes || "";
    if (!priorNotes.startsWith(prefix))
      await review.updateAsync({ ...info, notes: prefix + "\n" + priorNotes });
    const saved = (await draft.getAppStoreReviewDetailAsync()).attributes;
    check(
      saved.contactEmail &&
        saved.demoAccountName &&
        saved.notes.startsWith(prefix) &&
        fields.every((k) => saved[k] === info[k]),
      "Review access incomplete",
    );
    const savedListings = await draft.getLocalizationsAsync();
    check(
      savedListings.length === 5 &&
        savedListings.every(
          (l) =>
            l.attributes.whatsNew === notes[l.attributes.locale] &&
            l.attributes.description &&
            l.attributes.keywords,
        ),
      "Check listing",
    );
    if (!existing) await draft.updateBuildAsync({ buildId: target });
    check((await draft.getBuildAsync())?.id === target, "Wrong build");
    let submission = current[0];
    if (!submission) {
      check(!(await open()).length, "Concurrent submission");
      submission = await app.createReviewSubmissionAsync({ platform: ios });
      await submission.addAppStoreVersionToReviewItems(draft.id);
    }
    check(matching(await items(submission)), "Review items changed");
    const latest = await app.getAppStoreVersionsAsync();
    check(
      liveStates.includes(
        latest.find((v) => v.id === prior.id)?.attributes.appStoreState,
      ) && (await draft.getBuildAsync())?.id === target,
      "Release state changed",
    );
    const result = await submission.submitForReviewAsync();
    console.log("Apple submission", result.id, result.attributes.state);
  }
}
Release.run([], root)
  .then(() => process.exit(0))
  .catch((error) => {
    // Never print API request bodies, credentials or reviewer details.
    console.error(
      "Apple release check failed",
      error.name,
      error.statusCode || "",
      String(error.message)
        .split("\n")[0]
        .replace(/[^ ]{28,}/g, "…")
        .slice(0, 110),
    );
    process.exit(1);
  });
