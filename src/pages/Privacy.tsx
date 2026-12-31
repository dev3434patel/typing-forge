import { Link } from "react-router-dom";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { ADS_CONFIG } from "@/lib/ads/config";
import { MAIL } from "@/message/head";
import { SHARED_ACCOUNT, WEB_ACCOUNT } from "@/lib/shared-account";
import { accountParts } from "@/account/privacy-words";
import { CookieBody } from "@/cookies/CookieTable";
import { cookieWords } from "@/cookies/words";
import { site } from "@/cookie-items";
import "@/components/layout/sparow-account.css";

const external = "text-primary underline underline-offset-4";

/** Required AdSense disclosure. Shown only on builds that serve ads. */
function AdvertisingSection() {
  return (
    <section className="panel p-5 sm:p-7" id="advertising">
      <h2 className="text-lg font-medium">Advertising and cookies</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p>
          This site shows ads served by Google AdSense. Third-party vendors, including Google, use cookies
          and similar identifiers to serve ads based on your prior visits to this website and other websites,
          and to measure ads and prevent fraud. Google’s use of advertising cookies enables it and its
          partners to serve ads to you based on your visits to this and other sites on the Internet.
        </p>
        <p>
          You can opt out of personalised advertising in{" "}
          <a className={external} href="https://myadcenter.google.com/" target="_blank" rel="noreferrer">Google My Ad Center</a>,
          and opt out of some third-party vendors’ use of cookies for personalised advertising at{" "}
          <a className={external} href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer">aboutads.info</a>.
          Read{" "}
          <a className={external} href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer">how Google uses information from sites that use its services</a>.
        </p>
        <p>
          Visitors in the European Economic Area, the United Kingdom and Switzerland are asked for consent
          through Google’s certified consent message before personalised ads are shown. Everybody can change
          the choice at any time with “Cookies” at the bottom of every page. Where US state
          privacy laws apply, Google’s message offers the opt-out those laws require.
        </p>
        <p>
          SparowTyping does not send Google what you type, your texts or your single keys. Google’s ad
          code runs in the page, and Google may read public page content to choose relevant ads. Ads stay
          clear of the typing area and never appear inside games, races or sign-in.
        </p>
      </div>
    </section>
  );
}
/** The shared Sparow account. The words before the last part are the same on every Sparow site. */
const accountSections = (): [string, string][] => [
  ...accountParts({ name: "SparowTyping", desk: () => import("@/account-desk"), items: [], keeps: { en: WEB_ACCOUNT ? "your typing results, lessons, progress, game records and settings" : "your Hindi and Indian language results, your progress in the Hindi lessons and the setup you chose last", hi: "" } })
    .map(({ h, p }): [string, string] => [h, p.join(" ")]),
  WEB_ACCOUNT ? [
    "What goes into your account, and what stays here",
    "Into the account go the numbers of each session, the course and placement records, your rewards, game records, preferences, and your Hindi and Indian language results and lessons. For practice texts of this site, the learning record goes too: which key was expected, which one you pressed and when. It can show parts of those public texts. For your own passages and free writing, only the numbers and the counts of single keys go, never the text. The replays, imported themes and fonts, reminders and classes stay on this device. A session that you delete here is deleted in the account as well.",
  ] : [
    "What SparowTyping adds to your account",
    "Your typing sessions, preferences, handle, rankings, rooms and classes are kept in SparowTyping’s own database on the same server, as the next parts describe. They belong to your account, but they are not encrypted like the parts above, because rankings and races need to read them. Deleting your Sparow account deletes them too, and “Download everything” includes your profile, preferences and sessions. In your profile you can delete the typing data alone and keep the account.",
  ],
];
export default function Privacy() {
  const sections = [
    [
      "Practice on this device",
      "Without an account, your results and settings are stored in this browser and nowhere else. If the browser does not allow storage, the site says so, and everything is gone when you close the page. If you clear the site data or use another browser, the results are not there.",
    ],
    ...(SHARED_ACCOUNT ? accountSections() : []),
    ...(WEB_ACCOUNT ? [] : [[
      SHARED_ACCOUNT ? "Saving your results" : "Optional account sync",
      SHARED_ACCOUNT ? "While you are signed in, results of our own practice texts are sent to your account. If sending fails, the result stays in this browser and is sent later. The sign-in itself is kept in a protected cookie that no script can read." : "An account is kept on the server of this site. The sign-in is kept in a protected cookie that no script can read. While you are signed in, results of our own practice texts are sent to your account. If sending fails, the result stays in this browser and is sent later.",
    ]]),
    [
      "Your own texts",
      (WEB_ACCOUNT ? "Your own texts and free writing stay on this device. We have no copy of them." : "Your own texts and free writing stay on this device, unless you allow the upload for one test. Then the text, what you typed and the single keys of that test go to your account.") + " Please do not type passwords or secret texts here.",
    ],
    [
      "What a test leaves behind",
      "For each finished test we keep the text, what you typed, every key with its time, the help that was switched on, and the result. The single keys and their times are deleted after 90 days. The result stays until you delete the test or the account. For our own practice texts, the learning record stays as well: which key was expected, which one you pressed and when. Parts of those texts could be put together again from it. The course keeps which lessons you passed and with which result. For your own texts and free writing there is no such learning record. In the browser, old keys are deleted when the site is open; on the server, when your history is opened or in the regular clean-up. Files you downloaded stay where you saved them.",
    ],
    [
      "Public results",
      "In the rankings, other people see your public name and your result, never your email address. A result gets there only after the server has checked it. Practice without an account and races against the computer never appear there.",
    ],
    [
      "Game recordings and rewards",
      "The games keep your best results and up to six recorded runs, for example so that you can race against yourself. The recordings are deleted after 90 days, or together with the test they belong to. If the browser refuses to delete one, the site hides it and tells you. Your points and rewards are kept apart, with counts and times but without the text you typed. They stay when you delete a single test, so that nothing you earned is lost. On this device they stay until you delete all your results, in an account until you delete the account. They are personal data, not anonymous data. Points earned without an account never count in the rankings.",
    ],
    [
      "Themes, fonts and reminders",
      "Themes and fonts that you add stay in this browser and are never uploaded. They are part of the file with all your data, and are deleted with it. Reminders are off until you switch them on. They appear only inside this site, at most once a day and never while you type. There are no push messages, no emails and no tracking for them.",
    ],
    [
      "Friends, duels and Arena",
      "Friends and opponents see your public name, your progress in the race and your result, never your email address or your single keys. Whoever has the code of a private room can enter it. Recordings of a race are kept as long as those of a test and are deleted with it. If you block or report someone, the server keeps a note of it. A report is a request; we cannot promise when somebody looks at it. The check of a race cannot prove that a person typed it.",
    ],
    [
      "Placement test and course stars",
      "The placement asks for three short tests. A small note with their length, number of tries and results stays on this device, without the text and the single keys. It is deleted with the tests or with all your results. The placement and the stars in the course are advice for you, not a ranking and not a proof of who you are. With typing help switched on, no part of the course can be passed.",
    ],
    [
      "Classes",
      "A class can be kept on one device only. Then the names and numbers you enter stay in that browser, and so do the results of learners who type there. If the teacher sends a link to other computers, the learner sends a result code straight to the teacher and nothing of it reaches us. For a class on the server, the teacher needs an account; students join with a made-up name and a code, without an email address. Joining gives access to that class and to nothing else. When a student shares a result, the keys of that practice are sent so that the server can check it; the class keeps only the numbers, not the keys and not the text. Teachers see the made-up names and the numbers. Class codes are stored in scrambled form. A student who leaves takes their results out of the class; if the class or the teacher’s account is deleted, everything in it is deleted. Lists that a teacher downloads leave the names out unless the teacher chooses otherwise. Schools have to check for themselves which rules apply to them.",
    ],
    [
      "Keyboard Lab",
      "The lab remembers your keys only while the page is open. It saves and sends nothing. It asks the browser for the keyboard layout only when you press the button for it.",
    ],
    [
      "Typing games",
      "While you play, the keys stay in memory. After a run, its score, speed, accuracy, best combo and date are kept in this browser, and for your best Ghost Sprint also how far you were every quarter second. The words are not kept. Game results are not part of the rankings. They are in the file with all your data, and are deleted with your results or your account.",
    ],
    [
      "Use without internet",
      "So that the site opens without internet, the browser keeps a copy of its public files. Sign-in and personal data are never part of that copy. If you remove it, your results and settings stay.",
    ],
    [
      "When you write to us",
      `A message from the contact page or from Problems and ideas reaches us as an email. It holds what you typed into that form, the pictures you added, your email address if you gave one, the name of your browser and the size of your screen. It never holds your practice history. We use it to answer you and to improve SparowTyping. To stop floods of messages, a code made from your IP address is used to count the messages of the last hour. If you want a message deleted, write to ${MAIL}.`,
    ],
    [
      "Your controls",
      "In Settings you can save all your data as a file and reset your settings. In your profile you can delete single tests, all results or the account. The site always asks before it deletes. To delete data in an account you need to be online and signed in. Files you downloaded before are not deleted.",
    ],
    [
      "Server and connection",
      (ADS_CONFIG.enabled
        ? "This site uses no service that records what you do on it. Advertising is described below."
        : "This site uses no service that records what you do on it, and it shows no advertising.") + " The company that runs the server, the sign-in service and your browser may note technical data such as your IP address, by their own rules.",
    ],
  ];
  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-3xl space-y-7">
        <div>
          <p className="eyebrow">Privacy</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-semibold">
            Privacy & your data
          </h1>
          <p className="mt-4 text-muted-foreground leading-relaxed">
            What this site stores, what can leave your device, and what you can do about it. Updated{" "}
            30 December 2026.
          </p>
        </div>
        {sections.map(([title, text]) => (
          <section className="panel p-5 sm:p-7" key={title}>
            <h2 className="text-lg font-medium">{title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {text}
            </p>
          </section>
        ))}
        <section className="panel p-5 sm:p-7" id="cookies">
          <h2 className="text-lg font-medium mb-3">{cookieWords("en").head}</h2>
          <CookieBody site={site} />
        </section>
        {ADS_CONFIG.enabled && <AdvertisingSection />}
        <nav
          className="flex flex-wrap gap-4 text-sm"
          aria-label="Privacy resources"
        >
          <Link
            className="text-primary underline underline-offset-4 min-h-11 inline-flex items-center"
            to="/settings"
          >
            Settings and saving your data
          </Link>
          <Link
            className="text-primary underline underline-offset-4 min-h-11 inline-flex items-center"
            to="/profile"
          >
            Delete your data
          </Link>
          <Link
            className="text-primary underline underline-offset-4 min-h-11 inline-flex items-center"
            to="/offline"
          >
            Use without internet
          </Link>
        </nav>
      </main>
      <Footer />
    </div>
  );
}
