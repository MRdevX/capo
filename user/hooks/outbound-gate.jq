# Classify one Bash command for outbound-gate.sh.
# Prints one TSV line (decision, kind, reason, dir) for the first rule that matches, else nothing.
# Text matching per command segment: a net, not a sandbox. Cases: fixtures/outbound-gate.cases

def gitopts: "(\\s+(-[Cc]\\s+(\"[^\"]*\"|'[^']*'|\\S+)|--?[\\w-]+(=\\S+)?))*";
def method: "(\\s-X|\\s--method)(\\s+|=)?";
def readers: "\\b(cat|rg|grep|jq|head|tail|less|more|awk|sed|bat|strings|base64|xxd|source)\\b";
def writes: "(?i:POST|PUT|PATCH|DELETE)\\b";
def httpie: "(^|[\\s/])(https?|xhs?)(?=\\s)";
def localhost: "(localhost|127\\.0\\.0\\.1|\\[::1\\]|[\\w.-]+\\.(localhost|test))(:\\d+)?([/?#\"'\\s]|$)";
def secrets: "(^|[\\s\"'=/])(\\.env(?!\\.(example|sample|template)([\"'\\s]|$))(\\.[\\w.-]+)?([\"'\\s]|$)|secrets/|cert/)";

((.tool_input.command // "") | gsub("\\\\\\n"; " ")) as $c
| (.cwd // "") as $cwd
| first(
    $c | splits("\\|\\||&&|[;|\\n]")
    | if test("\\bsentry(-self)?\\s+api\\b")
         and (test(method + "(?!GET\\b)[A-Za-z]+"; "i") or test("\\s(-d|--data|-i|--input)(\\s|=|$)"))
      then ["deny", "sentry", "The error tracker is read-only here: no write method or request body on `sentry api`.", ""]

      elif test(readers) and test(secrets)
      then ["deny", "secret", "Reading .env*, secrets/ or cert/ is off limits. Refer to the variable name, not its value.", ""]

      elif test("\\bgit" + gitopts + "\\s+(push|commit)(\\s|$)")
      then ["ask", "git", "git commit/push records or sends work: needs the user's go.",
            (((capture("\\bgit\\b.*?\\s-C\\s+(?<d>\"[^\"]*\"|'[^']*'|\\S+)") | .d | gsub("^[\"']|[\"']$"; "")) // "")
             | if . == "" then $cwd else . end)]

      elif test("\\bgh(\\s+(-R|--repo)(\\s+|=)\\S+)?\\s+pr\\s+create\\b")
      then ["ask", "ghprcreate", "Opens a pull request: needs the user's go.", $cwd]

      elif test("\\bgh(\\s+(-R|--repo)(\\s+|=)\\S+)?\\s+(pr\\s+(comment|close|edit|review|merge|ready|reopen)|release\\s+(create|edit|delete|upload)|issue\\s+(create|comment|close|edit))\\b")
      then ["ask", "gh", "Changes a PR, release or issue on GitHub: needs the user's go.", ""]

      elif test("\\bgh\\s+api\\b") and (test("\\bgh\\s+api\\s+(-\\S+\\s+)*markdown\\b") | not)
           and (if test("\\sgraphql(\\s|$)") then ($c | test("\\bmutation\\b"))
                else test(method + "(POST|PATCH|PUT|DELETE)\\b"; "i")
                     or (test("\\s(-f|-F|--field|--raw-field|--input)(\\s|=)") and (test(method + "GET\\b"; "i") | not))
                end)
      then ["ask", "gh", "Writes through the GitHub API: needs the user's go.", ""]

      elif test("\\bacli\\s+jira\\s+workitem\\s+(?!(view|search|comment\\s+list|attachment\\s+list)\\b)[a-z]+")
      then ["ask", "acli", "Writes to Jira: needs the user's go.", ""]

      elif ((test("\\bcurl\\b") and (test("\\s(-[0-9aBfgGIijJkLlMnNOpqRsSvVZ#]*X\\s*|--request(\\s+|=))['\"]?" + writes)
                                     or test("\\s(-[0-9aBfgGIijJkLlMnNOpqRsSvVZ#]*[dFT]|--data(-[a-z]+)?(\\s|=)|--json(\\s|=)|--form(-string)?(\\s|=)|--upload-file(\\s|=))")))
            or (test("\\bwget\\b") and test("\\s--((post|body)-(data|file)(\\s|=)|method(\\s+|=)['\"]?(?!(?i:GET)\\b)\\w)"))
            or (test(httpie)
                and (test(httpie + "(\\s+-\\S+)*\\s+" + writes)
                     or (sub(httpie + "(\\s+-\\S+)*(\\s+(?i:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(?=\\s))?\\s+\\S+"; "")
                         | test("\\s['\"]?[\\w\\[][\\w.\\[\\]-]*(=(?!=)|:=|@)"))
                     or test("\\s--raw(\\s|=)")
                     or ((test("\\s<") or ($c | test("(^|[^|])\\|(?!\\|)\\s*(\\S*/)?(https?|xhs?)\\s")))
                         and (test("\\s(-I|--ignore-stdin)(\\s|$)") | not)))))
           and (test("(^|[\\s\"'=])" + localhost + "|\\s:\\d*(/|\\s|$)") as $bare
                | [match("\\b[a-zA-Z][\\w+.-]*://([^/@\\s\"']*@)?(\\[[^\\]]*\\]|[^/:?#\\s\"']+)"; "g") | .captures[-1].string]
                | (all(test("^" + localhost)) and (length > 0 or $bare)) | not)
      then ["ask", "http", "Sends data off the machine over HTTP: needs the user's go.", ""]

      else empty end
  )
| @tsv
